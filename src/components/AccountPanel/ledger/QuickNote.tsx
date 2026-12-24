// A thought about anything, said or typed in one tap from Your Table. It is
// the site's one note thread with no tea on it, kept in Your words. Adrian,
// 2026-12-24: "I don't really know what the note means", so the sheet says it.
import React from 'react';
import { Link } from 'react-router-dom';
import { Modal } from '../../shared/Modal';
import { NoteThread } from '../../shared/NoteThread';

export default function QuickNote({ onClose, wordsPath }: { onClose: () => void; /** Where the shop's owner reads every note. */ wordsPath: string | null }) {
  return (
    <Modal isOpen onClose={onClose} variant="sheet" title="Say a thought" clearBottomNav>
      <div className="px-5 pb-6 pt-4" data-testid="quick-note">
        <p className="m-0 mb-4 font-body text-ui-15 leading-relaxed text-tea-text-sec">Press the microphone and talk, or type it. An idea, a name, something to remember. Only you see it.</p>
        <NoteThread loose part="composer" larger placeholder="What is on your mind?" />
        <div className="mt-4"><NoteThread loose part="list" newestFirst limit={5} brief /></div>
        {wordsPath && <Link to={wordsPath} className="btn-quiet -ml-2 mt-2">All your words</Link>}
      </div>
    </Modal>
  );
}
