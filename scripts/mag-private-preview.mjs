import { createHash, randomUUID } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

export const previewFile = 'preview.json';
export const photoTypes = { jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png', webp: 'image/webp' };
const photoExtension = /\.(jpe?g|png|webp)$/i;
const stagingPattern = /^\.preview\.json\.(\d+)\.[\da-f-]{36}\.tmp$/;

function inside(root, file) {
  const relative = path.relative(root, file);
  return relative !== '..' && !relative.startsWith(`..${path.sep}`) && !path.isAbsolute(relative);
}

function readFile(file) {
  if (!fs.lstatSync(file).isFile()) throw new Error(`Expected a regular file: ${file}`);
  return fs.readFileSync(file);
}

function readApproval(file) {
  const response = JSON.parse(readFile(file));
  return response?.result ?? response;
}

function matchesApproval(record, draftPath, piece, hash) {
  return record?.schema === 'ar-create.magazine-send.v1' && record.approvedBy === 'human:adrian' &&
    record.path === draftPath && record.piece === piece && record.hash === hash;
}

export function readPrivatePreviewSnapshot(directory) {
  return JSON.parse(readFile(path.join(directory, previewFile)));
}

export function mayServePrivatePreview(directory, snapshot) {
  try {
    const receipt = readApproval(path.resolve(directory, snapshot.approvalFile ?? 'approval.json'));
    if (receipt?.hold !== null || receipt.path !== snapshot.path || !/^[a-f0-9]{64}$/.test(receipt.hash)) return false;
    // A trusted snapshot is already approved. A newer unapproved draft can
    // coexist with it, but a consent hold on the source applies to both.
    return receipt.hash !== snapshot.hash || matchesApproval(receipt.approval, snapshot.path, snapshot.piece, snapshot.hash);
  } catch {
    return false;
  }
}

function readFrame(root) {
  const { title, dek, author, subject, credit } = JSON.parse(readFile(path.join(root, 'frame.json')));
  const words = (value) => typeof value === 'string' && value.trim() !== '';
  if (!Array.isArray(title) || title.length !== 2 || !title.every(words) ||
      !words(dek) || !words(author) || !words(subject?.name) || !words(subject?.role) ||
      (subject.nameCn !== undefined && !words(subject.nameCn)) ||
      !Array.isArray(credit) || !credit.length || !credit.every(words)) {
    throw new Error('frame.json needs a two-line title, dek, author, subject name and role, and credit lines.');
  }
  const { name, nameCn, role } = subject;
  return { title, dek, author, subject: { name, nameCn, role }, credit };
}

function claimWriter(root, staging) {
  // Each writer creates its own marker before checking for peers. Only the
  // holder of a lone live marker may publish. A dead process leaves a uniquely
  // named file, so concurrent recovery cannot remove a new writer's marker.
  fs.writeFileSync(staging, '', { flag: 'wx', mode: 0o600 });
  for (const entry of fs.readdirSync(root)) {
    const match = stagingPattern.exec(entry);
    const other = path.join(root, entry);
    if (!match || other === staging) continue;
    try {
      process.kill(Number(match[1]), 0);
    } catch (error) {
      if (error.code === 'ESRCH') {
        fs.rmSync(other, { force: true });
        continue;
      }
    }
    throw new Error('Another preview write is in progress. Retry after it finishes.');
  }
}

function readApprovedDraft(draft, approval, relativeDraft, piece) {
  // Hash the same bytes that will be parsed. AR Create's approval read binds
  // those bytes to the vault-relative path and returns the current consent hold.
  const bytes = readFile(draft);
  const hash = createHash('sha256').update(bytes).digest('hex');
  const receipt = readApproval(approval);
  if (receipt?.hold !== null || receipt.path !== relativeDraft || receipt.hash !== hash ||
      !matchesApproval(receipt.approval, relativeDraft, piece, hash)) {
    throw new Error('AR Create approval is held, missing, or does not match this draft revision and piece.');
  }
  return { bytes, hash };
}

function canonicalPhotoNames(names, source) {
  const matched = new Map();
  for (const file of names) {
    const key = file.normalize('NFC');
    if (matched.has(key)) {
      throw new Error(`Ambiguous photo filename in ${source}: ${matched.get(key)} and ${file}.`);
    }
    matched.set(key, file);
  }
  return matched;
}

function preparePreview({ root, draft, relativeDraft, approval, piece, layout, staging }) {
  const { bytes, hash } = readApprovedDraft(draft, approval, relativeDraft, piece);
  const output = path.join(root, previewFile);
  const previousBytes = fs.existsSync(output) ? readFile(output) : undefined;
  const previous = previousBytes && JSON.parse(previousBytes);
  if (previous && (previous.path !== relativeDraft || previous.piece !== piece)) {
    throw new Error('This preview directory already belongs to a different manuscript or piece.');
  }

  const { body } = layout.draftBody(new TextDecoder('utf-8', { fatal: true }).decode(bytes));
  const retired = new Set(previous?.retiredEditKeys);
  const memory = layout.memoryOf(previous?.story, retired);
  const story = layout.parseDraft(body, memory);
  const keys = layout.textKeys(story);
  for (const key of memory.byText.keys()) {
    if (!keys.has(key)) retired.add(key);
  }
  const placed = [...new Set(layout.placedFiles(story))].sort();
  const imageDir = path.join(root, 'photos');
  const photoDirectory = fs.lstatSync(imageDir, { throwIfNoEntry: false });
  if (photoDirectory && !photoDirectory.isDirectory()) throw new Error('Keep photos inside the preview directory.');
  const onDisk = photoDirectory
    ? fs.readdirSync(imageDir).filter((file) => photoExtension.test(file) && file !== 'share.jpg').sort()
    : [];
  const placedNames = canonicalPhotoNames(placed, 'draft placements');
  const diskNames = canonicalPhotoNames(onDisk, 'preview photos');
  const missing = placed.filter(file => !diskNames.has(file.normalize('NFC')));
  const unplaced = onDisk.filter(file => !placedNames.has(file.normalize('NFC')));
  if (missing.length || unplaced.length) {
    throw new Error('Private preview photos must match the draft placements. ' +
      `Missing: ${missing.join(', ') || 'none'}. ` +
      `Unplaced: ${unplaced.join(', ') || 'none'}.`);
  }
  const photos = Object.fromEntries(placed.map((file) => {
    if (/[\\/?#%]/.test(file)) throw new Error(`Unsupported preview photo filename: ${file}`);
    const image = readFile(path.join(imageDir, diskNames.get(file.normalize('NFC'))));
    if (!image.length) throw new Error(`Empty preview photo: ${file}`);
    return [file, image.toString('base64')];
  }));
  const frame = readFrame(root);
  const approvalPath = path.resolve(approval);
  const relativeApproval = inside(root, approvalPath) ? path.relative(root, approvalPath) : approvalPath;
  const approvalFile = relativeApproval === 'approval.json' ? undefined : relativeApproval;
  const retiredEditKeys = retired.size ? [...retired].sort() : undefined;
  const next = Buffer.from(JSON.stringify({ path: relativeDraft, piece, hash, frame, story, photos, approvalFile, retiredEditKeys }) + '\n');
  const summary = `${keys.size} keyed passages, ${placed.length} photos. Offline.`;
  if (!staging) return `Check only: nothing written. ${summary}`;
  if (previousBytes?.equals(next)) return `Private preview already current. ${summary}`;

  fs.writeFileSync(staging, next);
  const current = readApprovedDraft(draft, approval, relativeDraft, piece);
  if (current.hash !== hash) throw new Error('The approved draft changed while preparing the preview. Retry with its current approval.');
  fs.renameSync(staging, output);
  return `Private preview saved. ${summary}`;
}

export function createPrivatePreview({ repo, devPath, piece, preview, approval, check, layout }) {
  const root = fs.realpathSync(preview);
  if (inside(fs.realpathSync(repo), root)) {
    throw new Error('Keep the private preview directory outside the Teajia checkout.');
  }
  const draft = fs.realpathSync(devPath);
  const relativeDraft = path.relative(root, draft).split(path.sep).join('/');
  if (!/^Workflow\/3-Develop\/DEV - [^/]+\.md$/.test(relativeDraft)) {
    throw new Error('Put the draft in the preview directory under its AR Create Workflow/3-Develop/DEV - ….md path.');
  }

  const options = { root, draft, relativeDraft, approval, piece, layout };
  if (check) return preparePreview(options);

  const staging = path.join(root, `.${previewFile}.${process.pid}.${randomUUID()}.tmp`);
  try {
    claimWriter(root, staging);
    return preparePreview({ ...options, staging });
  } finally {
    fs.rmSync(staging, { force: true });
  }
}
