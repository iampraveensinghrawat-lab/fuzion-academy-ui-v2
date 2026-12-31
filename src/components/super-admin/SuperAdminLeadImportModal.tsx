'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import toast from 'react-hot-toast';
import {
  AlertCircle,
  AlertTriangle,
  ArrowLeft,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Download,
  FileSpreadsheet,
  Flame,
  Loader2,
  RefreshCw,
  Upload,
  X,
} from 'lucide-react';
import { useModalEscape } from '@/lib/useModalEscape';
import {
  LEAD_IMPORT_FIELDS,
  MAX_LEAD_IMPORT_ROWS,
  SAMPLE_LEADS_HEADERS,
  SAMPLE_LEADS_ROWS,
  autoDetectColumnMap,
  detectGmbExtraColumns,
  extractSheetTable,
  hasGmbExtraColumns,
  mapRawRowsToLeads,
  type InvalidLeadRow,
  type LeadColumnMap,
  type LeadImportApiResponse,
  type LeadImportFieldKey,
  type MappedLeadCandidate,
} from '@/lib/saasLeadsImport';
import {
  formatMrrInr,
  getPlanDisplayName,
  type SaasLeadTemperature,
} from '@/lib/saasLeadsUtils';

export interface SuperAdminLeadImportModalProps {
  isOpen: boolean;
  onClose: () => void;
  onImported: () => void;
}

type ImportStep = 'upload' | 'preview' | 'result';

interface ParsedSheetData {
  headers: string[];
  rows: Record<string, unknown>[];
  headerRowNumber?: number;
}

interface PreviewEntry {
  rowIndex: number;
  kind: 'valid' | 'invalid';
  valid?: MappedLeadCandidate;
  invalid?: InvalidLeadRow;
}

const MAX_FILE_SIZE_BYTES = 5 * 1024 * 1024;
const ALLOWED_EXTENSIONS = ['.xlsx', '.xls', '.csv'];

const DEFAULT_SOURCE_OPTIONS: readonly string[] = [
  'Excel Import',
  'Google Maps / GMB',
  'Cold Call',
  'Instagram',
  'WhatsApp',
  'Referral',
  'Website Demo',
];

const DEFAULT_TEMPERATURE_OPTIONS: readonly { value: SaasLeadTemperature; label: string }[] = [
  { value: 'warm', label: 'Warm' },
  { value: 'hot', label: 'Hot' },
  { value: 'cold', label: 'Cold' },
];

function hasAllowedExtension(fileName: string): boolean {
  const lower = fileName.trim().toLowerCase();
  return ALLOWED_EXTENSIONS.some((ext) => lower.endsWith(ext));
}

function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export default function SuperAdminLeadImportModal({
  isOpen,
  onClose,
  onImported,
}: SuperAdminLeadImportModalProps) {
  const [mounted, setMounted] = useState(false);
  const [step, setStep] = useState<ImportStep>('upload');

  // File & workbook state
  const [fileName, setFileName] = useState('');
  const [fileSize, setFileSize] = useState(0);
  const [sheetNames, setSheetNames] = useState<string[]>([]);
  const [sheetsMap, setSheetsMap] = useState<Record<string, ParsedSheetData>>({});
  const [selectedSheet, setSelectedSheet] = useState('');
  const [parsing, setParsing] = useState(false);
  const [dragging, setDragging] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [downloadingSample, setDownloadingSample] = useState(false);

  // Mapping & import defaults
  const [columnMap, setColumnMap] = useState<LeadColumnMap>({});
  const [skipDuplicates, setSkipDuplicates] = useState(true);
  const [enrichGmbSignals, setEnrichGmbSignals] = useState(true);
  const [defaultSource, setDefaultSource] = useState('Excel Import');
  const [defaultTemperature, setDefaultTemperature] = useState<SaasLeadTemperature>('warm');

  // Submit & result state
  const [importing, setImporting] = useState(false);
  const [importError, setImportError] = useState<string | null>(null);
  const [result, setResult] = useState<LeadImportApiResponse | null>(null);
  const [clientInvalidSnapshot, setClientInvalidSnapshot] = useState<InvalidLeadRow[]>([]);
  const [errorsExpanded, setErrorsExpanded] = useState(false);

  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    setMounted(true);
  }, []);

  const resetAll = useCallback(() => {
    setStep('upload');
    setFileName('');
    setFileSize(0);
    setSheetNames([]);
    setSheetsMap({});
    setSelectedSheet('');
    setParsing(false);
    setDragging(false);
    setUploadError(null);
    setColumnMap({});
    setSkipDuplicates(true);
    setEnrichGmbSignals(true);
    setDefaultSource('Excel Import');
    setDefaultTemperature('warm');
    setImporting(false);
    setImportError(null);
    setResult(null);
    setClientInvalidSnapshot([]);
    setErrorsExpanded(false);
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
  }, []);

  const handleClose = useCallback(() => {
    if (importing || parsing) return;
    resetAll();
    onClose();
  }, [importing, parsing, resetAll, onClose]);

  const handleDone = useCallback(() => {
    onImported();
    resetAll();
    onClose();
  }, [onImported, resetAll, onClose]);

  useModalEscape(isOpen, () => {
    if (step === 'result') {
      handleDone();
    } else {
      handleClose();
    }
  });

  // Body scroll lock while open
  useEffect(() => {
    if (!isOpen || typeof document === 'undefined') return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = prevOverflow;
    };
  }, [isOpen]);

  const activeSheet = useMemo<ParsedSheetData>(
    () => sheetsMap[selectedSheet] ?? { headers: [], rows: [] },
    [sheetsMap, selectedSheet]
  );

  const detectedGmbColumns = useMemo(
    () => detectGmbExtraColumns(activeSheet.headers, columnMap),
    [activeSheet.headers, columnMap]
  );

  const detectedGmbColumnLabels = useMemo(
    () =>
      [
        detectedGmbColumns.ratingHeader,
        detectedGmbColumns.reviewsHeader,
        detectedGmbColumns.websiteHeader,
        detectedGmbColumns.addressHeader,
        detectedGmbColumns.distanceHeader,
      ].filter((h): h is string => Boolean(h)),
    [detectedGmbColumns]
  );

  const hasGmbCols = hasGmbExtraColumns(detectedGmbColumns);

  const mapResult = useMemo(() => {
    if (activeSheet.rows.length === 0) {
      return {
        validLeads: [] as MappedLeadCandidate[],
        invalidRows: [] as InvalidLeadRow[],
        emptyRowsSkipped: 0,
        gmbColumns: {},
        autoHotCount: 0,
      };
    }
    return mapRawRowsToLeads(activeSheet.rows, columnMap, {
      defaultSource,
      defaultTemperature,
      defaultStage: 'new',
      headers: activeSheet.headers,
      enrichGmbSignals,
    });
  }, [activeSheet.headers, activeSheet.rows, columnMap, defaultSource, defaultTemperature, enrichGmbSignals]);

  const leadsToImport = useMemo(
    () => mapResult.validLeads.slice(0, MAX_LEAD_IMPORT_ROWS),
    [mapResult.validLeads]
  );

  const isTruncatedToCap = mapResult.validLeads.length > MAX_LEAD_IMPORT_ROWS;
  const skippedOrInvalidCount = mapResult.invalidRows.length + mapResult.emptyRowsSkipped;

  const previewEntries = useMemo<PreviewEntry[]>(() => {
    const combined: PreviewEntry[] = [
      ...mapResult.validLeads.map((v) => ({
        rowIndex: v.rowIndex,
        kind: 'valid' as const,
        valid: v,
      })),
      ...mapResult.invalidRows.map((inv) => ({
        rowIndex: inv.rowIndex,
        kind: 'invalid' as const,
        invalid: inv,
      })),
    ];
    combined.sort((a, b) => a.rowIndex - b.rowIndex);
    return combined.slice(0, 5);
  }, [mapResult.validLeads, mapResult.invalidRows]);

  const handleSheetChange = (nextSheet: string) => {
    setSelectedSheet(nextSheet);
    setImportError(null);
    const sheetData = sheetsMap[nextSheet];
    if (sheetData) {
      const detectedMap = autoDetectColumnMap(sheetData.headers);
      setColumnMap(detectedMap);
      const detectedGmb = detectGmbExtraColumns(sheetData.headers, detectedMap);
      if (hasGmbExtraColumns(detectedGmb)) {
        setDefaultSource('Google Maps / GMB');
      }
    }
  };

  const handleColumnMapChange = (field: LeadImportFieldKey, nextHeader: string) => {
    setColumnMap((prev) => {
      const updated: LeadColumnMap = { ...prev };
      if (!nextHeader) {
        delete updated[field];
        return updated;
      }
      // Guarantee no two fields share the same column header
      for (const key of Object.keys(updated) as LeadImportFieldKey[]) {
        if (key !== field && updated[key] === nextHeader) {
          delete updated[key];
        }
      }
      updated[field] = nextHeader;
      return updated;
    });
  };

  const parseFile = useCallback(async (file: File) => {
    setUploadError(null);
    setImportError(null);

    if (!hasAllowedExtension(file.name)) {
      setUploadError('Unsupported file type. Please upload a .xlsx, .xls, or .csv file.');
      return;
    }

    if (file.size === 0) {
      setUploadError('This file is empty. Please choose a spreadsheet with lead rows.');
      return;
    }

    if (file.size > MAX_FILE_SIZE_BYTES) {
      setUploadError(
        `File is too large (${formatFileSize(file.size)}). Maximum allowed size is 5 MB.`
      );
      return;
    }

    setParsing(true);
    try {
      const XLSX = await import('xlsx');
      const arrayBuffer = await file.arrayBuffer();
      const workbook = XLSX.read(arrayBuffer, { type: 'array' });

      if (!workbook.SheetNames || workbook.SheetNames.length === 0) {
        setUploadError('No sheets were found in this workbook.');
        return;
      }

      const parsedSheets: Record<string, ParsedSheetData> = {};
      let firstNonEmptySheet = '';

      for (const name of workbook.SheetNames) {
        const worksheet = workbook.Sheets[name];
        if (!worksheet) {
          parsedSheets[name] = { headers: [], rows: [], headerRowNumber: 1 };
          continue;
        }
        const matrix = XLSX.utils.sheet_to_json<unknown[]>(worksheet, {
          header: 1,
          defval: '',
          raw: false,
        });
        const extracted = extractSheetTable(matrix);
        parsedSheets[name] = extracted;
        if (!firstNonEmptySheet && extracted.headers.length > 0 && extracted.rows.length > 0) {
          firstNonEmptySheet = name;
        }
      }

      if (!firstNonEmptySheet) {
        setUploadError('This spreadsheet appears to be empty. Add a header row and at least one lead row.');
        return;
      }

      const detectedMap = autoDetectColumnMap(parsedSheets[firstNonEmptySheet].headers);
      const detectedGmb = detectGmbExtraColumns(
        parsedSheets[firstNonEmptySheet].headers,
        detectedMap
      );
      setFileName(file.name);
      setFileSize(file.size);
      setSheetNames(workbook.SheetNames);
      setSheetsMap(parsedSheets);
      setSelectedSheet(firstNonEmptySheet);
      setColumnMap(detectedMap);
      if (hasGmbExtraColumns(detectedGmb)) {
        setDefaultSource('Google Maps / GMB');
      }
      setStep('preview');
    } catch {
      setUploadError(
        'Could not read this file. Make sure it is a valid, password-free .xlsx, .xls, or .csv spreadsheet.'
      );
    } finally {
      setParsing(false);
    }
  }, []);

  const handleFileInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      parseFile(file);
    }
  };

  const handleDrop = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    setDragging(false);
    const file = e.dataTransfer.files?.[0];
    if (file) {
      parseFile(file);
    }
  };

  const handleDownloadSample = async () => {
    setDownloadingSample(true);
    try {
      const XLSX = await import('xlsx');
      const aoa: (string | number)[][] = [
        [...SAMPLE_LEADS_HEADERS],
        ...SAMPLE_LEADS_ROWS.map((row) => [...row]),
      ];
      const worksheet = XLSX.utils.aoa_to_sheet(aoa);
      worksheet['!cols'] = SAMPLE_LEADS_HEADERS.map((header) => ({
        wch: Math.max(header.length + 6, 18),
      }));
      const workbook = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(workbook, worksheet, 'Leads');
      XLSX.writeFile(workbook, 'coaching-leads-sample.xlsx');
      toast.success('Sample Excel template downloaded');
    } catch {
      toast.error('Could not generate sample Excel file.');
    } finally {
      setDownloadingSample(false);
    }
  };

  const handleImportSubmit = async () => {
    setImportError(null);
    if (!columnMap.phone) {
      setImportError('Please map the Phone / WhatsApp column before importing.');
      return;
    }
    if (leadsToImport.length === 0) {
      setImportError('No valid leads are ready to import.');
      return;
    }

    setImporting(true);
    try {
      const res = await fetch('/api/super-admin/leads/import', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({
          leads: leadsToImport,
          skipDuplicates,
          defaultSource,
          defaultTemperature,
          defaultStage: 'new',
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setImportError(data?.error || 'Could not import leads. Please review your mapping and retry.');
        return;
      }

      const apiResult: LeadImportApiResponse = {
        importedCount: Number(data?.importedCount ?? 0),
        skippedDuplicatesCount: Number(data?.skippedDuplicatesCount ?? 0),
        invalidCount: Number(data?.invalidCount ?? 0),
        sampleErrors: Array.isArray(data?.sampleErrors) ? data.sampleErrors : [],
      };
      setClientInvalidSnapshot(mapResult.invalidRows);
      setResult(apiResult);
      setErrorsExpanded(false);
      setStep('result');
      onImported();
      toast.success(`Imported ${apiResult.importedCount} lead${apiResult.importedCount === 1 ? '' : 's'}`);
    } catch {
      setImportError('Network error while importing leads. Please try again.');
    } finally {
      setImporting(false);
    }
  };

  if (!mounted || !isOpen) return null;

  const combinedErrors: InvalidLeadRow[] = [
    ...(result?.sampleErrors ?? []),
    ...clientInvalidSnapshot.filter(
      (c) => !(result?.sampleErrors ?? []).some((s) => s.rowIndex === c.rowIndex)
    ),
  ].slice(0, 25);

  const stepMeta: Array<{ key: ImportStep; label: string; idx: number }> = [
    { key: 'upload', label: 'Upload', idx: 1 },
    { key: 'preview', label: 'Map & Preview', idx: 2 },
    { key: 'result', label: 'Summary', idx: 3 },
  ];

  const currentIdx = step === 'upload' ? 1 : step === 'preview' ? 2 : 3;

  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="lead-import-modal-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) {
          if (step === 'result') {
            handleDone();
          } else {
            handleClose();
          }
        }
      }}
      className="fixed inset-0 z-[999] bg-black/55 backdrop-blur-xs flex items-center justify-center p-3 sm:p-5"
    >
      <div
        className="liquid-glass-surface w-full max-w-4xl max-h-[92vh] rounded-3xl border shadow-2xl flex flex-col overflow-hidden"
        style={{
          backgroundColor: 'var(--fernly-surface)',
          borderColor: 'var(--fernly-border)',
          color: 'var(--fernly-text)',
        }}
      >
        {/* Header */}
        <div
          className="px-5 sm:px-6 py-4 border-b flex items-center justify-between gap-3 shrink-0"
          style={{ borderColor: 'var(--fernly-border)' }}
        >
          <div className="flex items-center gap-3 min-w-0">
            <div
              className="w-10 h-10 rounded-2xl flex items-center justify-center shrink-0"
              style={{
                backgroundColor: 'var(--fernly-accent-soft)',
                color: 'var(--fernly-accent-text)',
              }}
            >
              <FileSpreadsheet className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h2 id="lead-import-modal-title" className="text-base font-extrabold truncate">
                Import Leads from Excel / CSV
              </h2>
              <p className="text-[11px] truncate" style={{ color: 'var(--fernly-text-muted)' }}>
                Bulk upload coaching prospects from .xlsx, .xls, or .csv (up to {MAX_LEAD_IMPORT_ROWS} rows per batch)
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={step === 'result' ? handleDone : handleClose}
            disabled={importing || parsing}
            aria-label="Close import modal"
            className="p-2 rounded-full border hover:opacity-80 cursor-pointer disabled:opacity-50 shrink-0"
            style={{
              borderColor: 'var(--fernly-border)',
              backgroundColor: 'var(--fernly-canvas)',
            }}
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Step Indicator */}
        <div
          className="px-5 sm:px-6 py-2.5 border-b flex items-center gap-2 sm:gap-4 shrink-0 overflow-x-auto"
          style={{
            backgroundColor: 'var(--fernly-canvas)',
            borderColor: 'var(--fernly-border)',
          }}
        >
          {stepMeta.map((s, idx) => {
            const active = currentIdx === s.idx;
            const completed = currentIdx > s.idx;
            return (
              <React.Fragment key={s.key}>
                <div className="flex items-center gap-2 shrink-0">
                  <span
                    className="w-5 h-5 rounded-full text-[10px] font-extrabold flex items-center justify-center tabular-nums"
                    style={{
                      backgroundColor:
                        active || completed ? 'var(--fernly-accent)' : 'var(--fernly-surface)',
                      color: active || completed ? '#FFFFFF' : 'var(--fernly-text-muted)',
                      border:
                        active || completed ? 'none' : '1px solid var(--fernly-border)',
                    }}
                  >
                    {completed ? '✓' : s.idx}
                  </span>
                  <span
                    className="text-xs font-bold whitespace-nowrap"
                    style={{
                      color: active ? 'var(--fernly-text)' : 'var(--fernly-text-muted)',
                    }}
                  >
                    {s.label}
                  </span>
                </div>
                {idx < stepMeta.length - 1 && (
                  <div
                    className="h-px flex-1 min-w-[16px]"
                    style={{ backgroundColor: 'var(--fernly-border)' }}
                  />
                )}
              </React.Fragment>
            );
          })}
        </div>

        {/* Scrollable Body */}
        <div className="flex-1 overflow-y-auto px-5 sm:px-6 py-5 space-y-5 text-xs">
          {/* STEP 1: Upload */}
          {step === 'upload' && (
            <div className="space-y-4">
              {uploadError && (
                <div className="rounded-2xl border border-rose-200 bg-rose-50 text-rose-700 dark:border-rose-800/60 dark:bg-rose-950/40 dark:text-rose-200 px-4 py-3 flex items-start gap-2.5 text-xs font-semibold">
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>{uploadError}</span>
                </div>
              )}

              <div
                onDragOver={(e) => {
                  e.preventDefault();
                  setDragging(true);
                }}
                onDragLeave={(e) => {
                  e.preventDefault();
                  setDragging(false);
                }}
                onDrop={handleDrop}
                onClick={() => !parsing && fileInputRef.current?.click()}
                role="button"
                tabIndex={0}
                onKeyDown={(e) => {
                  if ((e.key === 'Enter' || e.key === ' ') && !parsing) {
                    e.preventDefault();
                    fileInputRef.current?.click();
                  }
                }}
                className="rounded-3xl border-2 border-dashed p-8 sm:p-12 text-center transition-colors cursor-pointer flex flex-col items-center gap-3"
                style={{
                  backgroundColor: dragging ? 'var(--fernly-accent-soft)' : 'var(--fernly-canvas)',
                  borderColor: dragging ? 'var(--fernly-accent)' : 'var(--fernly-border)',
                }}
              >
                <input
                  ref={fileInputRef}
                  type="file"
                  accept=".xlsx,.xls,.csv"
                  onChange={handleFileInputChange}
                  className="hidden"
                />
                <div
                  className="w-14 h-14 rounded-2xl flex items-center justify-center"
                  style={{
                    backgroundColor: 'var(--fernly-surface)',
                    color: 'var(--fernly-accent-text)',
                    border: '1px solid var(--fernly-border)',
                  }}
                >
                  {parsing ? (
                    <Loader2 className="w-6 h-6 animate-spin" />
                  ) : (
                    <Upload className="w-6 h-6" />
                  )}
                </div>
                <div className="space-y-1">
                  <p className="text-sm font-extrabold" style={{ color: 'var(--fernly-text)' }}>
                    {parsing
                      ? 'Reading spreadsheet...'
                      : dragging
                      ? 'Drop your file to upload'
                      : 'Drag and drop your Excel or CSV file here'}
                  </p>
                  <p className="text-xs" style={{ color: 'var(--fernly-text-muted)' }}>
                    or click to browse · Supports .xlsx, .xls, and .csv up to 5 MB
                  </p>
                </div>
                <span
                  className="mt-1 inline-flex items-center gap-1.5 px-4 py-2 rounded-full text-xs font-bold text-white"
                  style={{ backgroundColor: 'var(--fernly-accent)' }}
                >
                  <Upload className="w-3.5 h-3.5" />
                  Choose Spreadsheet
                </span>
              </div>

              {/* Sample Template Card */}
              <div
                className="rounded-2xl border p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                style={{
                  backgroundColor: 'var(--fernly-canvas)',
                  borderColor: 'var(--fernly-border)',
                }}
              >
                <div className="space-y-0.5 min-w-0">
                  <p className="text-xs font-extrabold" style={{ color: 'var(--fernly-text)' }}>
                    Need a ready-to-use format?
                  </p>
                  <p className="text-[11px]" style={{ color: 'var(--fernly-text-muted)' }}>
                    Download a sample spreadsheet with 3 coaching leads and auto-recognized headers.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={handleDownloadSample}
                  disabled={downloadingSample}
                  className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-full border text-xs font-bold hover:opacity-85 cursor-pointer disabled:opacity-60 shrink-0"
                  style={{
                    backgroundColor: 'var(--fernly-surface)',
                    borderColor: 'var(--fernly-border)',
                    color: 'var(--fernly-text)',
                  }}
                >
                  {downloadingSample ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Download className="w-3.5 h-3.5" />
                  )}
                  Download Sample Excel (.xlsx)
                </button>
              </div>
            </div>
          )}

          {/* STEP 2: Auto-Map & Preview */}
          {step === 'preview' && (
            <div className="space-y-4">
              {importError && (
                <div className="rounded-2xl border border-rose-200 bg-rose-50 text-rose-700 dark:border-rose-800/60 dark:bg-rose-950/40 dark:text-rose-200 px-4 py-3 flex items-start gap-2.5 text-xs font-semibold">
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>{importError}</span>
                </div>
              )}

              {/* Detected File & Sheet Switcher */}
              <div
                className="rounded-2xl border p-3.5 flex flex-wrap items-center justify-between gap-3"
                style={{
                  backgroundColor: 'var(--fernly-canvas)',
                  borderColor: 'var(--fernly-border)',
                }}
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <FileSpreadsheet
                    className="w-4 h-4 shrink-0"
                    style={{ color: 'var(--fernly-accent-text)' }}
                  />
                  <div className="min-w-0">
                    <p
                      className="text-xs font-extrabold truncate"
                      style={{ color: 'var(--fernly-text)' }}
                    >
                      {fileName}
                    </p>
                    <p className="text-[11px]" style={{ color: 'var(--fernly-text-muted)' }}>
                      {activeSheet.rows.length} rows detected · {activeSheet.headers.length} columns
                      {activeSheet.headerRowNumber && activeSheet.headerRowNumber > 1
                        ? ` · Header auto-detected at Row ${activeSheet.headerRowNumber}`
                        : ''}{' '}
                      · {formatFileSize(fileSize)}
                    </p>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  {sheetNames.length > 1 && (
                    <label className="inline-flex items-center gap-1.5 text-[11px] font-bold">
                      <span style={{ color: 'var(--fernly-text-muted)' }}>Sheet:</span>
                      <select
                        value={selectedSheet}
                        onChange={(e) => handleSheetChange(e.target.value)}
                        className="rounded-full border px-3 py-1.5 text-xs font-semibold focus:outline-none focus:ring-2 focus:ring-[var(--fernly-accent)]"
                        style={{
                          backgroundColor: 'var(--fernly-surface)',
                          borderColor: 'var(--fernly-border)',
                          color: 'var(--fernly-text)',
                        }}
                      >
                        {sheetNames.map((name) => (
                          <option key={name} value={name}>
                            {name}
                          </option>
                        ))}
                      </select>
                    </label>
                  )}

                  <button
                    type="button"
                    onClick={() => {
                      resetAll();
                    }}
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full border text-[11px] font-bold hover:opacity-85 cursor-pointer"
                    style={{
                      backgroundColor: 'var(--fernly-surface)',
                      borderColor: 'var(--fernly-border)',
                      color: 'var(--fernly-text)',
                    }}
                  >
                    <RefreshCw className="w-3 h-3" />
                    Change File
                  </button>
                </div>
              </div>

              {/* Column Mapping Grid */}
              <div className="space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="text-xs font-extrabold" style={{ color: 'var(--fernly-text)' }}>
                    Column Mapping
                  </h3>
                  <span className="text-[11px]" style={{ color: 'var(--fernly-text-muted)' }}>
                    Auto-detected — adjust any field as needed
                  </span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
                  {LEAD_IMPORT_FIELDS.map((field) => {
                    const mappedHeader = columnMap[field.key] ?? '';
                    const missingRequired = Boolean(field.required && !mappedHeader);
                    return (
                      <label
                        key={field.key}
                        className="rounded-2xl border p-2.5 flex flex-col gap-1"
                        style={{
                          backgroundColor: 'var(--fernly-canvas)',
                          borderColor: missingRequired
                            ? 'rgba(225, 29, 72, 0.55)'
                            : 'var(--fernly-border)',
                        }}
                      >
                        <span className="text-[11px] font-bold flex items-center justify-between gap-1">
                          <span style={{ color: 'var(--fernly-text)' }}>
                            {field.label}
                            {field.required && (
                              <span className="text-rose-600 dark:text-rose-400 ml-0.5">*</span>
                            )}
                          </span>
                          {mappedHeader && (
                            <span
                              className="text-[10px] font-bold"
                              style={{ color: 'var(--fernly-accent-text)' }}
                            >
                              Mapped
                            </span>
                          )}
                        </span>
                        <select
                          aria-label={`Map ${field.label}`}
                          value={mappedHeader}
                          onChange={(e) => handleColumnMapChange(field.key, e.target.value)}
                          className="w-full rounded-xl border px-2.5 py-1.5 text-xs focus:outline-none focus:ring-2 focus:ring-[var(--fernly-accent)]"
                          style={{
                            backgroundColor: 'var(--fernly-surface)',
                            borderColor: 'var(--fernly-border)',
                            color: mappedHeader ? 'var(--fernly-text)' : 'var(--fernly-text-muted)',
                          }}
                        >
                          <option value="">— Skip field —</option>
                          {activeSheet.headers.map((header) => (
                            <option key={header} value={header}>
                              {header}
                            </option>
                          ))}
                        </select>
                      </label>
                    );
                  })}
                </div>
              </div>

              {/* GMB Auto-Enrichment Banner */}
              {hasGmbCols && (
                <div
                  className="rounded-2xl border p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                  style={{
                    backgroundColor: 'var(--fernly-canvas)',
                    borderColor: enrichGmbSignals
                      ? 'rgba(16, 185, 129, 0.45)'
                      : 'var(--fernly-border)',
                  }}
                >
                  <div className="space-y-1 min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full border border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-800/60 dark:bg-emerald-950/50 dark:text-emerald-300 text-[10px] font-bold">
                        <CheckCircle2 className="w-3 h-3" />
                        GMB Auto-Enrichment
                      </span>
                      {enrichGmbSignals && mapResult.autoHotCount > 0 && (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full border border-amber-200 bg-amber-50 text-amber-800 dark:border-amber-800/60 dark:bg-amber-950/50 dark:text-amber-300 text-[10px] font-bold">
                          <Flame className="w-3 h-3" />
                          {mapResult.autoHotCount} auto-scored Hot
                        </span>
                      )}
                    </div>
                    <p className="text-[11px] leading-relaxed" style={{ color: 'var(--fernly-text-muted)' }}>
                      {enrichGmbSignals ? (
                        <>
                          Merging{' '}
                          <span className="font-semibold" style={{ color: 'var(--fernly-text)' }}>
                            {detectedGmbColumnLabels.join(', ')}
                          </span>{' '}
                          into Notes and auto-estimating plans from review counts when blank.
                        </>
                      ) : (
                        'Auto-enrichment is off. Extra GMB columns will be skipped during import.'
                      )}
                    </p>
                  </div>

                  <button
                    type="button"
                    role="switch"
                    aria-checked={enrichGmbSignals}
                    onClick={() => setEnrichGmbSignals((prev) => !prev)}
                    className="flex items-center justify-between gap-2.5 rounded-xl border px-3 py-2 text-left cursor-pointer shrink-0"
                    style={{
                      backgroundColor: 'var(--fernly-surface)',
                      borderColor: 'var(--fernly-border)',
                    }}
                  >
                    <span className="text-xs font-bold whitespace-nowrap" style={{ color: 'var(--fernly-text)' }}>
                      Auto-enrich GMB data
                    </span>
                    <span
                      className="w-9 h-5 rounded-full p-0.5 transition-colors flex items-center shrink-0"
                      style={{
                        backgroundColor: enrichGmbSignals
                          ? 'var(--fernly-accent)'
                          : 'var(--fernly-border)',
                        justifyContent: enrichGmbSignals ? 'flex-end' : 'flex-start',
                      }}
                    >
                      <span className="w-4 h-4 rounded-full bg-white shadow-xs" />
                    </span>
                  </button>
                </div>
              )}

              {/* Defaults Bar */}
              <div
                className="rounded-2xl border p-3.5 grid grid-cols-1 sm:grid-cols-3 gap-3 items-center"
                style={{
                  backgroundColor: 'var(--fernly-canvas)',
                  borderColor: 'var(--fernly-border)',
                }}
              >
                <button
                  type="button"
                  role="switch"
                  aria-checked={skipDuplicates}
                  onClick={() => setSkipDuplicates((prev) => !prev)}
                  className="flex items-center justify-between gap-3 rounded-xl border px-3 py-2 text-left cursor-pointer"
                  style={{
                    backgroundColor: 'var(--fernly-surface)',
                    borderColor: 'var(--fernly-border)',
                  }}
                >
                  <span className="text-xs font-bold" style={{ color: 'var(--fernly-text)' }}>
                    Skip duplicate phone numbers
                  </span>
                  <span
                    className="w-9 h-5 rounded-full p-0.5 transition-colors flex items-center shrink-0"
                    style={{
                      backgroundColor: skipDuplicates
                        ? 'var(--fernly-accent)'
                        : 'var(--fernly-border)',
                      justifyContent: skipDuplicates ? 'flex-end' : 'flex-start',
                    }}
                  >
                    <span className="w-4 h-4 rounded-full bg-white shadow-xs" />
                  </span>
                </button>

                <label className="flex flex-col gap-1">
                  <span className="text-[11px] font-bold" style={{ color: 'var(--fernly-text-muted)' }}>
                    Default Source
                  </span>
                  <select
                    value={defaultSource}
                    onChange={(e) => setDefaultSource(e.target.value)}
                    className="rounded-xl border px-3 py-2 text-xs font-semibold focus:outline-none focus:ring-2 focus:ring-[var(--fernly-accent)]"
                    style={{
                      backgroundColor: 'var(--fernly-surface)',
                      borderColor: 'var(--fernly-border)',
                      color: 'var(--fernly-text)',
                    }}
                  >
                    {DEFAULT_SOURCE_OPTIONS.map((source) => (
                      <option key={source} value={source}>
                        {source}
                      </option>
                    ))}
                  </select>
                </label>

                <label className="flex flex-col gap-1">
                  <span className="text-[11px] font-bold" style={{ color: 'var(--fernly-text-muted)' }}>
                    Default Temperature
                  </span>
                  <select
                    value={defaultTemperature}
                    onChange={(e) => setDefaultTemperature(e.target.value as SaasLeadTemperature)}
                    className="rounded-xl border px-3 py-2 text-xs font-semibold focus:outline-none focus:ring-2 focus:ring-[var(--fernly-accent)]"
                    style={{
                      backgroundColor: 'var(--fernly-surface)',
                      borderColor: 'var(--fernly-border)',
                      color: 'var(--fernly-text)',
                    }}
                  >
                    {DEFAULT_TEMPERATURE_OPTIONS.map((t) => (
                      <option key={t.value} value={t.value}>
                        {t.label}
                      </option>
                    ))}
                  </select>
                </label>
              </div>

              {/* Cap Warning */}
              {isTruncatedToCap && (
                <div className="rounded-2xl border border-amber-200 bg-amber-50 text-amber-800 dark:border-amber-800/60 dark:bg-amber-950/40 dark:text-amber-200 px-4 py-2.5 flex items-center gap-2 text-xs font-semibold">
                  <AlertTriangle className="w-4 h-4 shrink-0" />
                  <span>
                    {mapResult.validLeads.length} valid leads detected. Only the first{' '}
                    {MAX_LEAD_IMPORT_ROWS} will be imported in this batch — split the file to import
                    the remaining leads.
                  </span>
                </div>
              )}

              {/* Live Preview Table */}
              <div className="space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="text-xs font-extrabold" style={{ color: 'var(--fernly-text)' }}>
                    Preview (First {previewEntries.length} rows)
                  </h3>
                  <p className="text-xs font-bold tabular-nums">
                    <span style={{ color: 'var(--fernly-accent-text)' }}>
                      {mapResult.validLeads.length} ready to import
                    </span>
                    <span style={{ color: 'var(--fernly-text-muted)' }}>
                      {' '}
                      • {skippedOrInvalidCount} skipped/invalid
                    </span>
                  </p>
                </div>

                <div
                  className="rounded-2xl border overflow-hidden"
                  style={{ borderColor: 'var(--fernly-border)' }}
                >
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-xs border-collapse">
                      <thead>
                        <tr
                          className="border-b text-[10px] font-bold uppercase tracking-wider"
                          style={{
                            backgroundColor: 'var(--fernly-canvas)',
                            borderColor: 'var(--fernly-border)',
                            color: 'var(--fernly-text-muted)',
                          }}
                        >
                          <th className="py-2.5 px-3">Owner</th>
                          <th className="py-2.5 px-3">Coaching Center</th>
                          <th className="py-2.5 px-3">Phone</th>
                          <th className="py-2.5 px-3">City</th>
                          <th className="py-2.5 px-3">Plan / MRR</th>
                          <th className="py-2.5 px-3">Status</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y" style={{ borderColor: 'var(--fernly-border)' }}>
                        {previewEntries.length === 0 ? (
                          <tr>
                            <td
                              colSpan={6}
                              className="py-8 text-center"
                              style={{ color: 'var(--fernly-text-muted)' }}
                            >
                              No non-empty rows found on this sheet.
                            </td>
                          </tr>
                        ) : (
                          previewEntries.map((entry) => {
                            if (entry.kind === 'valid' && entry.valid) {
                              const lead = entry.valid;
                              return (
                                <tr
                                  key={`row-${entry.rowIndex}`}
                                  style={{ borderColor: 'var(--fernly-border)' }}
                                >
                                  <td className="py-2.5 px-3 font-semibold whitespace-nowrap">
                                    {lead.ownerName}
                                  </td>
                                  <td className="py-2.5 px-3 font-extrabold whitespace-nowrap">
                                    {lead.coachingName}
                                  </td>
                                  <td className="py-2.5 px-3 tabular-nums whitespace-nowrap">
                                    +{lead.phone}
                                  </td>
                                  <td
                                    className="py-2.5 px-3 whitespace-nowrap"
                                    style={{ color: 'var(--fernly-text-muted)' }}
                                  >
                                    {lead.city || '—'}
                                  </td>
                                  <td className="py-2.5 px-3 tabular-nums whitespace-nowrap">
                                    {getPlanDisplayName(lead.targetPlan)} ·{' '}
                                    <span
                                      className="font-bold"
                                      style={{ color: 'var(--fernly-accent-text)' }}
                                    >
                                      {formatMrrInr(lead.expectedMrrInr ?? 0)}
                                    </span>
                                  </td>
                                  <td className="py-2.5 px-3 whitespace-nowrap">
                                    <div className="inline-flex items-center gap-1.5">
                                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full border border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-800/60 dark:bg-emerald-950/50 dark:text-emerald-300 text-[10px] font-bold">
                                        <CheckCircle2 className="w-3 h-3" />
                                        Ready
                                      </span>
                                      {lead.temperature === 'hot' ? (
                                        <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-full border border-rose-200 bg-rose-50 text-rose-700 dark:border-rose-800/60 dark:bg-rose-950/50 dark:text-rose-300 text-[10px] font-bold">
                                          <Flame className="w-2.5 h-2.5" />
                                          Hot
                                        </span>
                                      ) : lead.temperature === 'warm' ? (
                                        <span className="inline-flex items-center px-1.5 py-0.5 rounded-full border border-amber-200 bg-amber-50 text-amber-800 dark:border-amber-800/60 dark:bg-amber-950/50 dark:text-amber-300 text-[10px] font-bold">
                                          Warm
                                        </span>
                                      ) : (
                                        <span className="inline-flex items-center px-1.5 py-0.5 rounded-full border border-sky-200 bg-sky-50 text-sky-700 dark:border-sky-800/60 dark:bg-sky-950/50 dark:text-sky-300 text-[10px] font-bold">
                                          Cold
                                        </span>
                                      )}
                                    </div>
                                  </td>
                                </tr>
                              );
                            }

                            const inv = entry.invalid!;
                            return (
                              <tr
                                key={`row-${entry.rowIndex}`}
                                className="bg-rose-50/40 dark:bg-rose-950/20"
                                style={{ borderColor: 'var(--fernly-border)' }}
                              >
                                <td className="py-2.5 px-3 whitespace-nowrap">
                                  {inv.rawName || '—'}
                                </td>
                                <td
                                  className="py-2.5 px-3 whitespace-nowrap"
                                  style={{ color: 'var(--fernly-text-muted)' }}
                                >
                                  Row {inv.rowIndex}
                                </td>
                                <td className="py-2.5 px-3 tabular-nums whitespace-nowrap">
                                  {inv.rawPhone || '—'}
                                </td>
                                <td
                                  className="py-2.5 px-3"
                                  style={{ color: 'var(--fernly-text-muted)' }}
                                >
                                  —
                                </td>
                                <td
                                  className="py-2.5 px-3"
                                  style={{ color: 'var(--fernly-text-muted)' }}
                                >
                                  —
                                </td>
                                <td className="py-2.5 px-3 whitespace-nowrap">
                                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full border border-rose-200 bg-rose-50 text-rose-700 dark:border-rose-800/60 dark:bg-rose-950/50 dark:text-rose-300 text-[10px] font-bold">
                                    <AlertCircle className="w-3 h-3" />
                                    Invalid: {inv.reason}
                                  </span>
                                </td>
                              </tr>
                            );
                          })
                        )}
                      </tbody>
                    </table>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* STEP 3: Result Summary */}
          {step === 'result' && result && (
            <div className="space-y-5 py-2">
              <div className="text-center space-y-2">
                <div
                  className="w-14 h-14 rounded-2xl mx-auto flex items-center justify-center"
                  style={{
                    backgroundColor: 'var(--fernly-accent-soft)',
                    color: 'var(--fernly-accent-text)',
                  }}
                >
                  <CheckCircle2 className="w-7 h-7" />
                </div>
                <h3 className="text-lg font-extrabold" style={{ color: 'var(--fernly-text)' }}>
                  Bulk Import Complete
                </h3>
                <p className="text-xs" style={{ color: 'var(--fernly-text-muted)' }}>
                  Your coaching leads pipeline has been refreshed with the newly imported prospects.
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div
                  className="rounded-2xl border p-4 text-center space-y-1"
                  style={{
                    backgroundColor: 'var(--fernly-canvas)',
                    borderColor: 'var(--fernly-border)',
                  }}
                >
                  <p
                    className="text-[11px] font-bold uppercase tracking-wider"
                    style={{ color: 'var(--fernly-text-muted)' }}
                  >
                    Imported
                  </p>
                  <p
                    className="text-3xl font-extrabold tabular-nums"
                    style={{ color: 'var(--fernly-accent-text)' }}
                  >
                    {result.importedCount}
                  </p>
                </div>

                <div
                  className="rounded-2xl border p-4 text-center space-y-1"
                  style={{
                    backgroundColor: 'var(--fernly-canvas)',
                    borderColor: 'var(--fernly-border)',
                  }}
                >
                  <p
                    className="text-[11px] font-bold uppercase tracking-wider"
                    style={{ color: 'var(--fernly-text-muted)' }}
                  >
                    Duplicates Skipped
                  </p>
                  <p className="text-3xl font-extrabold tabular-nums text-amber-600 dark:text-amber-400">
                    {result.skippedDuplicatesCount}
                  </p>
                </div>

                <div
                  className="rounded-2xl border p-4 text-center space-y-1"
                  style={{
                    backgroundColor: 'var(--fernly-canvas)',
                    borderColor: 'var(--fernly-border)',
                  }}
                >
                  <p
                    className="text-[11px] font-bold uppercase tracking-wider"
                    style={{ color: 'var(--fernly-text-muted)' }}
                  >
                    Invalid
                  </p>
                  <p className="text-3xl font-extrabold tabular-nums text-rose-600 dark:text-rose-400">
                    {result.invalidCount + clientInvalidSnapshot.length}
                  </p>
                </div>
              </div>

              {combinedErrors.length > 0 && (
                <div
                  className="rounded-2xl border overflow-hidden"
                  style={{
                    backgroundColor: 'var(--fernly-canvas)',
                    borderColor: 'var(--fernly-border)',
                  }}
                >
                  <button
                    type="button"
                    onClick={() => setErrorsExpanded((prev) => !prev)}
                    className="w-full px-4 py-3 flex items-center justify-between gap-2 text-xs font-bold cursor-pointer hover:opacity-85"
                    style={{ color: 'var(--fernly-text)' }}
                  >
                    <span className="inline-flex items-center gap-2">
                      <AlertTriangle className="w-4 h-4 text-amber-600 dark:text-amber-400" />
                      View skipped / invalid row details ({combinedErrors.length})
                    </span>
                    {errorsExpanded ? (
                      <ChevronUp className="w-4 h-4" />
                    ) : (
                      <ChevronDown className="w-4 h-4" />
                    )}
                  </button>

                  {errorsExpanded && (
                    <div
                      className="border-t max-h-52 overflow-y-auto divide-y"
                      style={{ borderColor: 'var(--fernly-border)' }}
                    >
                      {combinedErrors.map((err, idx) => (
                        <div
                          key={`${err.rowIndex}-${idx}`}
                          className="px-4 py-2.5 flex flex-wrap items-center justify-between gap-2 text-[11px]"
                          style={{ borderColor: 'var(--fernly-border)' }}
                        >
                          <div className="min-w-0">
                            <span className="font-extrabold tabular-nums mr-2">
                              Row {err.rowIndex}
                            </span>
                            {(err.rawName || err.rawPhone) && (
                              <span style={{ color: 'var(--fernly-text-muted)' }}>
                                {[err.rawName, err.rawPhone].filter(Boolean).join(' · ')}
                              </span>
                            )}
                          </div>
                          <span className="text-rose-600 dark:text-rose-400 font-semibold">
                            {err.reason}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}

              {clientInvalidSnapshot.length > 0 && result.invalidCount === 0 && (
                <p
                  className="text-[11px] text-center"
                  style={{ color: 'var(--fernly-text-muted)' }}
                >
                  {clientInvalidSnapshot.length} invalid row
                  {clientInvalidSnapshot.length === 1 ? '' : 's'} were filtered out during preview
                  before uploading.
                </p>
              )}
            </div>
          )}
        </div>

        {/* Footer */}
        <div
          className="px-5 sm:px-6 py-4 border-t flex flex-wrap items-center justify-between gap-2.5 shrink-0"
          style={{
            borderColor: 'var(--fernly-border)',
            backgroundColor: 'var(--fernly-canvas)',
          }}
        >
          {step === 'upload' && (
            <>
              <span className="text-[11px]" style={{ color: 'var(--fernly-text-muted)' }}>
                Tip: Columns like Owner, Coaching Name, WhatsApp No, City &amp; Students map automatically.
              </span>
              <button
                type="button"
                onClick={handleClose}
                disabled={parsing}
                className="px-4 py-2 rounded-full text-xs font-bold hover:opacity-80 cursor-pointer disabled:opacity-50"
                style={{ color: 'var(--fernly-text-muted)' }}
              >
                Cancel
              </button>
            </>
          )}

          {step === 'preview' && (
            <>
              <button
                type="button"
                onClick={resetAll}
                disabled={importing}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full text-xs font-bold hover:opacity-80 cursor-pointer disabled:opacity-50"
                style={{ color: 'var(--fernly-text-muted)' }}
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                Back
              </button>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={handleClose}
                  disabled={importing}
                  className="px-4 py-2 rounded-full text-xs font-bold hover:opacity-80 cursor-pointer disabled:opacity-50"
                  style={{ color: 'var(--fernly-text-muted)' }}
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={handleImportSubmit}
                  disabled={importing || leadsToImport.length === 0 || !columnMap.phone}
                  className="inline-flex items-center gap-2 px-5 py-2.5 rounded-full text-xs font-bold text-white shadow-sm hover:opacity-95 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                  style={{ backgroundColor: 'var(--fernly-accent)' }}
                >
                  {importing && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                  <span>
                    {importing
                      ? 'Importing...'
                      : `Import ${leadsToImport.length} Lead${leadsToImport.length === 1 ? '' : 's'}`}
                  </span>
                </button>
              </div>
            </>
          )}

          {step === 'result' && (
            <>
              <button
                type="button"
                onClick={resetAll}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full border text-xs font-bold hover:opacity-85 cursor-pointer"
                style={{
                  backgroundColor: 'var(--fernly-surface)',
                  borderColor: 'var(--fernly-border)',
                  color: 'var(--fernly-text)',
                }}
              >
                <Upload className="w-3.5 h-3.5" />
                Import Another File
              </button>
              <button
                type="button"
                onClick={handleDone}
                className="inline-flex items-center gap-2 px-6 py-2.5 rounded-full text-xs font-bold text-white shadow-sm hover:opacity-95 cursor-pointer"
                style={{ backgroundColor: 'var(--fernly-accent)' }}
              >
                Done
              </button>
            </>
          )}
        </div>
      </div>
    </div>,
    document.body
  );
}
