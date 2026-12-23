import React, { useState, useEffect, useRef } from 'react';
import Papa from 'papaparse';
import { Upload, X, Trash2, Download, Pencil } from 'lucide-react';
import { api, ApiError } from '../../lib/api';
import { useToast } from './Toast';
import { Modal } from '../../components/shared/Modal';
import { BatchPicker } from './BatchPicker';
import { enteredCostCell } from '../productUpdatePayload';
import { plainCostWords } from '../../lib/costRefusalWords';
/* The row-to-payload conversion lives in its own module so it can be CALLED.
   While it sat in this file the only guard on it was a scan of this file's
   source, and a scan cannot go red: appending `?? 0` to the cost reader turned
   every blank price cell back into a free tea with the suite still green. */
import {
  csvRowToProduct, isMissingOrUnknown, type CsvStagingRow,
} from '../lib/csvImportRows';

type StagingRow = CsvStagingRow;
type StockRequest = { products: ReturnType<typeof csvRowToProduct>[]; batchId?: string; receipt?: string };
const isWare = (row: StagingRow) => row.type.trim().toLowerCase() === 'teaware';
const inputClass = 'admin-input h-tap mt-1 px-2 w-full min-w-0 text-ui-14';
const purposeOptions = (
  <>
    <option value="working">Working</option>
    <option value="sample">Sample</option>
    <option value="personal">Personal</option>
  </>
);

// Helper to normalize and find keys
const getSafeValue = (row: any, keys: string[]) => {
  const rowKeys = Object.keys(row);
  for (const key of keys) {
    // 1. Exact match
    if (row[key] !== undefined && row[key] !== null && row[key] !== '') return row[key];
    
    // 2. Normalized match
    const normalize = (k: string) => k.toLowerCase().replace(/[^a-z0-9]/g, '');
    const searchKey = normalize(key);
    const foundKey = rowKeys.find(k => normalize(k) === searchKey);
    
    if (foundKey && row[foundKey] !== undefined && row[foundKey] !== null && row[foundKey] !== '') {
      return row[foundKey];
    }
  }
  return '';
};

export const CsvImportModal = ({ isOpen, onClose, onComplete }: { isOpen: boolean; onClose: () => void; onComplete: () => void }) => {
  const { showToast } = useToast();
  const fileInput = useRef<HTMLInputElement>(null);
  const mounted = useRef(false);
  React.useLayoutEffect(() => {
    mounted.current = true;
    return () => { mounted.current = false; };
  }, []);
  const [awaitingReply, setAwaitingReply] = useState<StockRequest | null>(null);
  const waitingIds = new Set(awaitingReply?.products.map(product => product.client_row_id));
  const [reading, setReading] = useState(false);
  const [readError, setReadError] = useState('');
  const [interruption, setInterruption] = useState('');
  const [stage, setStage] = useState<'upload' | 'staging' | 'uploading'>('upload');
  const [editingBatch, setEditingBatch] = useState(false);
  const [intakeBatchId, setIntakeBatchId] = useState<string | null>(null);
  const [stagingData, setStagingData] = useState<StagingRow[]>([]);
  // Keep the chosen rows in place while correcting them. Filtering again
  // uses the current validation results, including any newly fixed rows.
  const [filter, setFilter] = useState<{ kind: 'all' | 'ready' | 'issues'; ids?: Set<string> }>({ kind: 'all' });
  const chooseFilter = (kind: typeof filter.kind, rows = stagingData) => {
    const ids = kind === 'all' ? undefined : new Set(rows.filter(row => row.isValid === (kind === 'ready')).map(row => row.id));
    setFilter({ kind, ids });
  };
  const [editing, setEditing] = useState<StagingRow | null>(null);
  const [receiptLabel, setReceiptLabel] = useState('');
  
  // Progress State
  const [uploadProgress, setUploadProgress] = useState(0);
  const [totalRecords, setTotalRecords] = useState(0);

  useEffect(() => {
    if (!isOpen) {
      setStage('upload');
      setStagingData([]);
      setFilter({ kind: 'all' });
      setAwaitingReply(null);
      setEditing(null);
      setUploadProgress(0);
    }
  }, [isOpen]);

  const validateRow = (row: StagingRow): { isValid: boolean, status: string, errors: string[] } => {
    const errors: string[] = [];
    let status = 'Active';

    // 1. Critical Identity Fields (Must exist to be valid row)
    if (isMissingOrUnknown(row.type)) errors.push('Missing Type');
    if (isMissingOrUnknown(row.productName) && isMissingOrUnknown(row.givenName)) errors.push('Missing Name'); 
    const units = isWare(row);
    const stock = units ? row.quantityUnits : row.stockAmount;
    if (!isMissingOrUnknown(stock)) {
      const numeric = stock.replace(/[^0-9.-]/g, '');
      const quantity = Number(numeric);
      if (!numeric || !Number.isFinite(quantity)) errors.push(units ? 'Invalid units' : 'Invalid stock');
      else if (quantity < 0) errors.push('Stock cannot be negative.');
      else if (units && !Number.isInteger(quantity)) errors.push('Enter a whole number of units.');
    }

    // 2. Draft Logic (Incomplete Data)
    const missingGrams = !units && isMissingOrUnknown(row.grams);
    const missingStock = isMissingOrUnknown(stock);
    /* Read by the same helper the row's payload is built with, so the badge in
       the review grid and the figure that goes on the wire cannot disagree
       about whether a price was written. */
    const missingCost = enteredCostCell(row.costAmount) === null || isMissingOrUnknown(row.currency);

    if (missingGrams || missingStock || missingCost) {
        status = 'Draft';
    }

    return { isValid: errors.length === 0, status, errors };
  };

  const handleDownloadTemplate = () => {
    const templateData = [
      {
        Type: 'Oolong',
        'Given Name': 'Ali High',
        'Chinese Name': '阿里山',
        'Product Name': 'Alishan High Mountain',
        Year: '2024',
        Grams: '600',
        Stock: '550',
        'Cost Amount': '3000',
        'Cost Currency': 'NT',
        Vendor: 'Chen Family',
        Restockable: 'Yes',
        'Personal Collection': 'No',
        Purpose: 'Working'
      },
      {
        Type: 'Sheng',
        'Given Name': 'Old Ban',
        'Chinese Name': '老班章',
        'Product Name': 'Lao Ban Zhang',
        Year: '2015',
        Grams: '357',
        Stock: 'Unknown', 
        'Cost Amount': '500',
        'Cost Currency': 'RMB',
        Vendor: 'Farmer Li',
        Restockable: '',
        'Personal Collection': 'Yes',
        Purpose: 'Personal'
      }
    ];

    const csv = Papa.unparse(templateData);
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const link = document.createElement('a');
    const url = URL.createObjectURL(blob);
    link.setAttribute('href', url);
    link.setAttribute('download', 'teajia_import_template.csv');
    link.style.visibility = 'hidden';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || reading) return;
    e.target.value = '';
    setReading(true);
    setInterruption('');
    setReadError('');
    Papa.parse(file, {
      header: true,
      skipEmptyLines: 'greedy',
      error: () => {
        setReading(false);
        setReadError('Couldn’t read this file. Choose a CSV file and try again.');
      },
      complete: (results: Papa.ParseResult<Record<string, string>>) => {
        setReading(false);
        if (!results.data.length) {
          setReadError('This file has no stock rows. Add a tea below the column names and try again.');
          return;
        }
        const issue = results.errors.find(error => error.type === 'Quotes' || error.code === 'TooManyFields');
        if (issue) {
          setReadError('Check the commas and quotation marks in the CSV file, then try again.');
          return;
        }
        const rows = results.data.map((row: any, index: number) => {
          
          const getType = () => getSafeValue(row, ['Type', 'Category']);
          const getGivenName = () => getSafeValue(row, ['Given Name', 'GivenName', 'Title']);
          const getChineseName = () => getSafeValue(row, ['Chinese Name', 'ChineseName', 'Chinese']);
          const getProductName = () => getSafeValue(row, ['Product Name', 'ProductName', 'Name', 'Cultivar']);
          const getYear = () => getSafeValue(row, ['Year', 'Age', 'Harvest Year']);
          
          const getForm = () => getSafeValue(row, ['Form', 'Leaf Form', 'Tea Form', 'Shape', 'Style']);
          const getGrams = () => getSafeValue(row, ['Quantity Purchased', 'Grams', 'Bag Size', 'Weight']);
          const getCostAmount = () => getSafeValue(row, ['Cost Amount', 'Cost', 'Bag Cost', 'Price']);
          const getCurrency = () => getSafeValue(row, ['Cost Currency', 'Currency']);
          
          const getStock = () => getSafeValue(row, ['Stock', 'Stock Amount', 'Current Stock', 'Qty']);
          const getVendor = () => getSafeValue(row, ['Vendor', 'Source', 'Supplier']);
          const getOriginCountry = () => getSafeValue(row, ['Origin Country', 'Country', 'Origin']);
          const getOriginRegion = () => getSafeValue(row, ['Origin Region', 'Region']);

          // Boolean flags
          const getPersonal = () => getSafeValue(row, ['Personal Collection', 'Personal', 'Is Personal']);
          const getRestockable = () => getSafeValue(row, ['Restockable', 'Restock', 'Can Reorder']);
          const purposeValue = String(getSafeValue(row, ['Purpose', 'Inventory Purpose']) || '').trim().toLowerCase();

          // Teaware-specific fields
          const getMaterial = () => getSafeValue(row, ['Material', 'Clay', 'Body']);
          const getCapacityMl = () => getSafeValue(row, ['Capacity', 'Capacity ML', 'Volume', 'Capacity (ml)']);
          const getTeawareCategory = () => getSafeValue(row, ['Teaware Category', 'Teaware Type', 'Category']);
          const getQuantityUnits = () => getSafeValue(row, ['Units', 'Quantity Units', 'Pieces', 'Count']);

          // FIX: Strictly return boolean, handle empty strings as false
          const isYes = (val: string) => {
             if (!val) return false;
             return ['yes', 'true', '1', 'y'].includes(val.toString().toLowerCase().trim());
          };

          const purpose = purposeValue === 'sample' || purposeValue === 'personal' || purposeValue === 'working'
            ? purposeValue : (isYes(getPersonal()) ? 'personal' : 'working');
          const newRow: StagingRow = {
            id: `row-${index}`,
            type: (getType() || '').trim(),
            givenName: (getGivenName() || '').trim(),
            chineseName: (getChineseName() || '').trim(),
            productName: (getProductName() || '').trim(),
            form: (getForm() || '').trim(),
            year: (getYear() || '').trim(),
            grams: (getGrams() || '').trim(),
            costAmount: (getCostAmount() || '').trim(),
            currency: (getCurrency() || '').trim(),
            stockAmount: (getStock() || '').trim(),
            vendor: (getVendor() || '').trim(),
            originCountry: (getOriginCountry() || '').trim(),
            originRegion: (getOriginRegion() || '').trim(),
            isPersonal: purpose === 'personal',
            purpose,
            canReorder: isYes(getRestockable()),
            description: (getSafeValue(row, ['Description', 'Desc']) || '').trim(),
            lore: (getSafeValue(row, ['Lore', 'Story', 'Stories', 'History', 'Background']) || '').trim(),
            tastingNotes: (getSafeValue(row, ['Tasting Notes', 'TastingNotes', 'Tasting', 'Flavors', 'Flavor Notes']) || '').trim(),
            processingNotes: (getSafeValue(row, ['Processing Notes', 'ProcessingNotes', 'Processing', 'Production Notes']) || '').trim(),
            terroir: (getSafeValue(row, ['Terroir', 'Terrain', 'Environment', 'Growing Conditions']) || '').trim(),
            mood: (getSafeValue(row, ['Mood', 'Feeling']) || '').trim(),
            experience: (getSafeValue(row, ['Experience', 'Feeling Description', 'Works', 'Notes']) || '').trim(),
            material: (getMaterial() || '').trim(),
            capacityMl: (getCapacityMl() || '').trim(),
            teawareCategory: (getTeawareCategory() || '').trim(),
            quantityUnits: (getQuantityUnits() || '').trim(),
            status: 'Active',
            isValid: true,
            errors: []
          };
          
          const validation = validateRow(newRow);
          newRow.isValid = validation.isValid;
          newRow.status = validation.status;
          newRow.errors = validation.errors;
          return newRow;
        });
        setFilter({ kind: 'all' });
        setStagingData(rows);
        setStage('staging');
      }
    });
  };

  const deleteRow = (id: string) => {
    const newData = stagingData.filter(r => r.id !== id);
    setStagingData(newData);
    if (!newData.length) setStage('upload');
  };

  const updateRow = (id: string, patch: Partial<StagingRow>) => {
    const next = stagingData.map(row => {
      if (row.id !== id) return row;
      const updated = { ...row, ...patch, serverIssue: undefined };
      const validation = validateRow(updated);
      return { ...updated, ...validation };
    });
    setStagingData(next);
  };

  const applyPurposeToAll = (purpose: 'working' | 'sample' | 'personal') => {
    setStagingData(rows => rows.map(row => ({ ...row, purpose, isPersonal: purpose === 'personal' })));
  };

  const handleCommit = async () => {
    if (editingBatch || stage !== 'staging') return;
    setStage('uploading');
    setUploadProgress(0);

    const rowsToInsert = stagingData.filter(r => r.isValid);
    if (rowsToInsert.length === 0) {
      showToast("No valid rows to import.", 'error');
      setStage('staging');
      return;
    }

    // The Worker uses both the receipt and the submitted row to recognise
    // retries. Keep those exact values until it acknowledges the row.
    const request = awaitingReply || {
      products: rowsToInsert.map(row => csvRowToProduct({ ...row, type: row.type.trim() })),
      batchId: intakeBatchId ?? undefined,
      receipt: receiptLabel.trim() || undefined,
    };
    const { products, batchId, receipt } = request;
    setTotalRecords(products.length);
    const confirmedIds = new Set<string>();
    const skippedReasons = new Map<string, string>();
    let interrupted = false;
    let retry: StockRequest | null = null;
    let rejection = '';
    const batchSize = 50;
    for (let start = 0; start < products.length; start += batchSize) {
      const batch = products.slice(start, start + batchSize);
      const pending = new Set(batch.map(row => row.client_row_id));
      let results: unknown;
      try {
        const reply = await api.products.bulkCreate(batch, batchId, receipt);
        results = reply?.results;
      } catch (error) {
        // Earlier rows of the request may have committed before a failure.
        // A new request rejected during validation never reached insertion.
        if (error instanceof ApiError) {
          results = error.data?.results;
          if (error.status === 400 && !awaitingReply) {
            rejection = error.data?.code === 'batch_account_mismatch'
              ? 'Choose a batch for the current shop and try again.'
              : 'Check the stock values and batch, then try again.';
          }
          if (!awaitingReply && typeof error.data?.failed_client_row_id === 'string') {
            pending.delete(error.data.failed_client_row_id);
          }
        }
        interrupted = true;
      }
      // Unmounting (including a change of shop) ends this import session.
      if (!mounted.current) return;
      if (Array.isArray(results)) {
        for (const result of results) {
          const id = result?.client_row_id;
          if (!pending.has(id)) continue;
          if (result.status === 'inserted' || result.status === 'replayed') confirmedIds.add(id);
          else if (result.status === 'skipped') skippedReasons.set(id, plainCostWords(result.reason) || 'Not imported');
          else continue;
          pending.delete(id);
        }
      }
      setUploadProgress(confirmedIds.size);
      if (pending.size && !rejection) {
        retry = { batchId, receipt, products: batch.filter(row => pending.has(row.client_row_id)) };
        interrupted = true;
      }
      if (interrupted) break;
    }
    setAwaitingReply(retry);

    const unresolved = stagingData.filter(row => !confirmedIds.has(row.id)).map(row => {
      const reason = skippedReasons.get(row.id);
      return reason ? { ...row, isValid: false, serverIssue: reason, errors: [...row.errors, reason] } : row;
    });
    if (confirmedIds.size) onComplete();
    if (!unresolved.length) {
      onClose();
      return;
    }
    setStagingData(unresolved);
    chooseFilter(interrupted || unresolved.some(row => row.isValid) ? 'all' : 'issues', unresolved);
    setStage('staging');
    const count = confirmedIds.size;
    const message = `${count} row${count === 1 ? '' : 's'} confirmed. ${unresolved.length} left to review.`;
    const next = retry ? 'Retry unchanged rows to confirm what was saved.' : rejection || 'Check stock before retrying the remaining rows.';
    setInterruption(interrupted ? `Import interrupted. ${message} ${next}` : '');
    if (!interrupted) showToast(message, count ? 'success' : 'error');
  };

  if (!isOpen) return null;

  const visibleRows = stagingData.filter(row => !filter.ids || filter.ids.has(row.id));
  const issueFilter = filter.kind;
  const ready = stagingData.filter(row => row.isValid).length;
  const issues = stagingData.length - ready;
  const sharedPurpose = stagingData.every(row => row.purpose === stagingData[0]?.purpose) ? stagingData[0]?.purpose : '';
  const physicalCount = stagingData.filter(row => {
    const value = isWare(row) ? row.quantityUnits : row.stockAmount;
    return Number(String(value).replace(/[^0-9.-]/g, '')) > 0;
  }).length;
  const submitting = stage === 'uploading';
  const filters = [
    ['all', `${stagingData.length} Total`],
    ['ready', `${ready} Ready`],
    ['issues', `${issues} ${issues === 1 ? 'Issue' : 'Issues'}`],
  ] as const;

  return (
    <>
      <Modal key={stage} isOpen clearBottomNav ariaLabel="CSV import" hideClose initialFocus="container"
        onClose={() => { if (!submitting) onClose(); }} disableBackdropClose={stage !== 'upload'}
        className={stage === 'staging' ? '!max-w-6xl' : undefined}>
        <div className="flex items-center justify-between gap-2 px-3 sm:px-5 py-2 border-b border-tea-border">
          <h2 className="h3 text-tea-text">Import stock</h2>
          {!submitting && (
            <button type="button" onClick={onClose} className="tap-target text-tea-text-sec hover:text-tea-text" aria-label="Close">
              <X size={16} />
            </button>
          )}
        </div>

        {stage === 'upload' && (
          <div className="p-4 space-y-3">
            <p className="text-ui-14 text-tea-text">Choose a CSV with the product name, type, cost and currency. Include stock in grams, or units for teaware.</p>
            {readError && <p role="alert" className="text-ui-13 text-tea-text-sec">{readError}</p>}
            <input ref={fileInput} type="file" accept=".csv" hidden onChange={handleFileUpload} />
            <div className="flex flex-wrap items-center justify-end gap-2">
              <button type="button" onClick={handleDownloadTemplate} className="btn-secondary tap-target !min-h-tap">
                <Download size={14} /> Download template
              </button>
              <button type="button" className="btn-primary tap-target !min-h-tap" disabled={reading} onClick={() => fileInput.current?.click()}>
                <Upload size={14} /> {reading ? 'Reading file…' : 'Select CSV file'}
              </button>
            </div>
          </div>
        )}

        {stage === 'staging' && (
          <>
            {interruption && <p role="alert" className="text-ui-13 text-tea-text px-3 sm:px-5 pt-3">{interruption}</p>}
            <div className="flex flex-wrap items-center justify-between gap-2 px-3 sm:px-5 py-2">
              <div className="flex flex-wrap items-center gap-1" role="group" aria-label="Filter stock rows">
                {filters.map(([filter, label]) => (
                  <button type="button" key={filter} aria-pressed={issueFilter === filter}
                    onClick={() => chooseFilter(filter)}
                    className={`tap-target text-ui-12 px-2 ${issueFilter === filter ? 'pill-active' : 'pill'}`}>
                    {label}
                  </button>
                ))}
              </div>
              <span className="text-ui-12 text-tea-text-sec">{physicalCount} opening balance{physicalCount === 1 ? '' : 's'}</span>
              <label className="flex items-center gap-2 text-ui-12 text-tea-text-sec">
                <span className="shrink-0">Purpose for all</span>
                <select aria-label="Purpose for all rows" value={sharedPurpose} disabled={!!awaitingReply}
                  onChange={e => applyPurposeToAll(e.target.value as StagingRow['purpose'])}
                  className={inputClass}>
                  {!sharedPurpose && <option value="" disabled>Mixed</option>}
                  {purposeOptions}
                </select>
              </label>
            </div>

            <ul aria-label="Stock rows" className="divide-y divide-tea-border border-y border-tea-border">
              {visibleRows.map(row => {
                const name = row.productName || row.givenName || 'unnamed row';
                const waiting = waitingIds.has(row.id);
                const stock = isWare(row) ? row.quantityUnits : row.stockAmount;
                const stockText = isMissingOrUnknown(stock) ? 'No count' : `${stock} ${isWare(row) ? 'units' : 'g'}`;
                const costText = isMissingOrUnknown(row.costAmount) ? 'No cost' : `${row.costAmount} ${row.currency || '—'}`;
                return (
                  <li key={row.id} className="px-3 sm:px-5 py-2 space-y-1">
                    <div className="flex items-center gap-2 text-ui-12 text-tea-text-sec">
                      <p className="min-w-0 break-words flex-1">
                        {[waiting ? 'Awaiting confirmation' : row.isValid ? row.status : 'Check row', row.givenName !== row.productName && row.givenName, row.year,
                          row.vendor, !isWare(row) && !isMissingOrUnknown(row.grams) && `${row.grams} g purchased`,
                          row.canReorder && 'Restockable'].filter(Boolean).join(' · ')}
                      </p>
                      <button type="button" disabled={waiting} onClick={() => deleteRow(row.id)} className="tap-target shrink-0 text-tea-text-sec hover:text-tea-text" aria-label={`Remove ${name}`}>
                        <Trash2 size={15} />
                      </button>
                    </div>
                    {row.errors.length > 0 && <p className="text-ui-13 text-tea-text" title={row.errors.join(', ')}>{row.errors.join(' · ')}</p>}
                    <div className="grid grid-cols-2 gap-2 sm:grid-cols-4 lg:grid-cols-6 items-end">
                      <label className="col-span-2 min-w-0 text-ui-12 text-tea-text-sec">
                        Product name
                        <input disabled={waiting} aria-label={`Product name for ${name}`} value={row.productName} placeholder={row.givenName || undefined}
                          onChange={e => updateRow(row.id, { productName: e.target.value })} className={inputClass} />
                      </label>
                      <label className="min-w-0 text-ui-12 text-tea-text-sec">
                        Type
                        <input disabled={waiting} aria-label={`Type for ${name}`} value={row.type} onChange={e => updateRow(row.id, { type: e.target.value })} className={inputClass} />
                      </label>
                      <label className="min-w-0 text-ui-12 text-tea-text-sec">
                        Purpose
                        <select disabled={waiting} aria-label={`Purpose for ${name}`} value={row.purpose}
                          onChange={e => updateRow(row.id, { purpose: e.target.value as StagingRow['purpose'], isPersonal: e.target.value === 'personal' })}
                          className={inputClass}>{purposeOptions}</select>
                      </label>
                      <button type="button" className="btn-secondary btn-words tap-target !min-h-tap col-span-2 min-w-0"
                        disabled={waiting} aria-label={`Edit stock and cost for ${name}, ${stockText}, ${costText}`}
                        onClick={event => { event.currentTarget.focus(); setEditing(row); }}>
                        <Pencil size={13} className="shrink-0" />
                        <span className="min-w-0 truncate">{stockText} · {costText}</span>
                      </button>
                    </div>
                  </li>
                );
              })}
            </ul>
            {!visibleRows.length && <p role="status" className="px-3 sm:px-5 py-3 text-ui-13 text-tea-text-sec">
              {issueFilter === 'issues' ? 'No rows need review.' : 'No rows are ready yet.'}
            </p>}

            <div className="px-3 sm:px-5 py-3 space-y-3">
              <fieldset disabled={!!awaitingReply} className="grid sm:grid-cols-2 gap-3 min-w-0">
                <div className="min-w-0">
                  <BatchPicker value={intakeBatchId} onChange={setIntakeBatchId} onEditingChange={setEditingBatch} label="Add this import to batch" />
                </div>
                <label className="min-w-0 text-ui-12 text-tea-text-sec">Receipt / invoice label
                  <input value={receiptLabel} onChange={e => setReceiptLabel(e.target.value)} placeholder="Invoice or delivery" className={inputClass} />
                </label>
              </fieldset>
              <div className="flex flex-wrap items-center justify-between gap-1">
                <div className="flex items-center gap-1">
                  <button type="button" onClick={onClose} className="tap-target text-ui-12 text-tea-text-sec hover:text-tea-text">Cancel</button>
                  <button type="button" disabled={!!awaitingReply} onClick={() => setStage('upload')} className="tap-target text-ui-12 text-tea-text-sec hover:text-tea-text">Back</button>
                </div>
                <button type="button" onClick={handleCommit} disabled={editingBatch || ready === 0} className="btn-primary btn-words tap-target !min-h-tap">
                  {awaitingReply ? `Retry ${waitingIds.size} row${waitingIds.size === 1 ? '' : 's'}` : `Import Ready (${ready})`}
                </button>
              </div>
            </div>
          </>
        )}

        {submitting && (
          <div className="p-5 space-y-2" role="status">
            <p className="text-ui-14 text-tea-text">Importing {uploadProgress} of {totalRecords} rows…</p>
            <progress className="w-full" aria-label="Imported rows" value={uploadProgress} max={totalRecords} />
          </div>
        )}
      </Modal>
      {editing && (
        <Modal isOpen clearBottomNav title="Stock and cost" onClose={() => setEditing(null)}>
          <form className="p-4 space-y-3 text-ui-13 text-tea-text-sec" onSubmit={event => {
            event.preventDefault();
            updateRow(editing.id, { costAmount: editing.costAmount, currency: editing.currency.trim(),
              quantityUnits: editing.quantityUnits, stockAmount: editing.stockAmount });
            setEditing(null);
          }}>
            <p className="break-words text-tea-text">{editing.productName || editing.givenName || 'Unnamed row'}</p>
            <label className="block">
              {isWare(editing) ? 'Units in stock' : 'Stock in grams'}
              <input inputMode="decimal" value={isWare(editing) ? editing.quantityUnits : editing.stockAmount}
                onChange={e => setEditing({ ...editing, [isWare(editing) ? 'quantityUnits' : 'stockAmount']: e.target.value })} className={inputClass} />
            </label>
            <div className="grid grid-cols-2 gap-2">
              <label className="min-w-0">Total cost
                <input inputMode="decimal" value={editing.costAmount} onChange={e => setEditing({ ...editing, costAmount: e.target.value })} className={inputClass} />
              </label>
              <label className="min-w-0">Currency
                <input value={editing.currency} onChange={e => setEditing({ ...editing, currency: e.target.value })} className={inputClass} />
              </label>
            </div>
            <div className="flex items-center justify-between gap-2">
              <button type="button" onClick={() => setEditing(null)} className="tap-target text-tea-text-sec hover:text-tea-text">Cancel</button>
              <button type="submit" className="btn-primary tap-target !min-h-tap">Save row</button>
            </div>
          </form>
        </Modal>
      )}
    </>
  );
};
