import { strFromU8, unzipSync } from 'fflate';
import { XMLParser } from 'fast-xml-parser';

export interface ParsedSheet {
  name: string;
  rows: string[][];
}

const ARRAY_TAG_NAMES = new Set(['row', 'c', 'si', 'r', 'sheet', 'Relationship']);

const xmlParser = new XMLParser({
  ignoreAttributes: false,
  attributeNamePrefix: '@_',
  trimValues: false,
  parseTagValue: false,
  isArray: (tagName) => ARRAY_TAG_NAMES.has(tagName),
});

function colRefToIndex(ref: string): number {
  let idx = 0;
  for (let i = 0; i < ref.length; i++) {
    const code = ref.charCodeAt(i);
    if (code >= 65 && code <= 90) {
      idx = idx * 26 + (code - 64);
    } else if (code >= 97 && code <= 122) {
      idx = idx * 26 + (code - 96);
    } else {
      break;
    }
  }
  return idx > 0 ? idx - 1 : -1;
}

function extractTextNode(node: unknown): string {
  if (node === null || node === undefined) return '';
  if (typeof node === 'string' || typeof node === 'number' || typeof node === 'boolean') {
    return String(node);
  }
  if (Array.isArray(node)) {
    return node.map(extractTextNode).join('');
  }
  if (typeof node === 'object') {
    const obj = node as Record<string, unknown>;
    if ('#text' in obj) {
      return String(obj['#text'] ?? '');
    }
    if ('t' in obj) {
      return extractTextNode(obj.t);
    }
    if ('r' in obj) {
      return extractTextNode(obj.r);
    }
  }
  return '';
}

function parseSharedStrings(files: Record<string, Uint8Array>): string[] {
  const sstBytes = files['xl/sharedStrings.xml'];
  if (!sstBytes) return [];
  const doc = xmlParser.parse(strFromU8(sstBytes)) as {
    sst?: { si?: Array<Record<string, unknown>> };
  };
  const items = doc.sst?.si ?? [];
  return items.map((si) => extractTextNode(si));
}

export function readXlsxSheets(buffer: Uint8Array): ParsedSheet[] {
  const files = unzipSync(buffer);
  const sharedStrings = parseSharedStrings(files);

  const wbBytes = files['xl/workbook.xml'];
  const relsBytes = files['xl/_rels/workbook.xml.rels'];
  if (!wbBytes || !relsBytes) {
    throw new Error('Invalid XLSX archive: missing workbook.xml or relationships');
  }

  const wbDoc = xmlParser.parse(strFromU8(wbBytes)) as {
    workbook?: { sheets?: { sheet?: Array<Record<string, string>> } };
  };
  const relsDoc = xmlParser.parse(strFromU8(relsBytes)) as {
    Relationships?: { Relationship?: Array<Record<string, string>> };
  };

  const relMap = new Map<string, string>();
  for (const rel of relsDoc.Relationships?.Relationship ?? []) {
    if (rel['@_Id'] && rel['@_Target']) {
      let target = rel['@_Target'].replace(/^\/+/, '');
      if (!target.startsWith('xl/')) {
        target = `xl/${target}`;
      }
      relMap.set(rel['@_Id'], target);
    }
  }

  const sheets: ParsedSheet[] = [];
  for (const sh of wbDoc.workbook?.sheets?.sheet ?? []) {
    const name = sh['@_name'] ?? 'Sheet';
    const rId = sh['@_r:id'];
    const target = rId ? relMap.get(rId) : undefined;
    if (!target || !files[target]) continue;

    const sheetDoc = xmlParser.parse(strFromU8(files[target])) as {
      worksheet?: { sheetData?: { row?: Array<Record<string, unknown>> } };
    };
    const xmlRows = sheetDoc.worksheet?.sheetData?.row ?? [];
    const parsedRows: string[][] = [];

    for (const xmlRow of xmlRows) {
      const cells = (xmlRow.c as Array<Record<string, unknown>> | undefined) ?? [];
      const rowValues: string[] = [];
      let fallbackCol = 0;

      for (const cell of cells) {
        const ref = typeof cell['@_r'] === 'string' ? cell['@_r'] : '';
        const colIdx = ref ? colRefToIndex(ref) : fallbackCol;
        const targetIdx = colIdx >= 0 ? colIdx : fallbackCol;
        fallbackCol = targetIdx + 1;

        while (rowValues.length <= targetIdx) {
          rowValues.push('');
        }

        const cellType = typeof cell['@_t'] === 'string' ? cell['@_t'] : '';
        let value = '';
        if (cellType === 's') {
          const rawIdx = extractTextNode(cell.v);
          const idx = Number.parseInt(rawIdx, 10);
          value = Number.isFinite(idx) && idx >= 0 && idx < sharedStrings.length ? sharedStrings[idx] : '';
        } else if (cellType === 'inlineStr') {
          value = extractTextNode(cell.is);
        } else if ('v' in cell) {
          value = extractTextNode(cell.v);
        } else if ('is' in cell) {
          value = extractTextNode(cell.is);
        }

        rowValues[targetIdx] = value.trim();
      }

      parsedRows.push(rowValues);
    }

    sheets.push({ name, rows: parsedRows });
  }

  return sheets;
}

export function sheetToRecords(
  sheet: ParsedSheet,
  headerRowIndex = 0,
): { headers: string[]; records: Array<Record<string, string>> } {
  if (sheet.rows.length <= headerRowIndex) {
    return { headers: [], records: [] };
  }

  const headers = sheet.rows[headerRowIndex].map((h) => h.trim());
  const records: Array<Record<string, string>> = [];

  for (let i = headerRowIndex + 1; i < sheet.rows.length; i++) {
    const row = sheet.rows[i];
    if (!row || row.every((cell) => !cell)) continue;
    const rec: Record<string, string> = {};
    for (let c = 0; c < headers.length; c++) {
      const key = headers[c];
      if (!key) continue;
      rec[key] = row[c] ?? '';
    }
    records.push(rec);
  }

  return { headers, records };
}

export function parseDlaDateToIso(raw: string): string | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;

  // ISO already
  if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) {
    return trimmed;
  }

  // MM/DD/YYYY (used in Shipments/Cancellations workbook)
  const slashMatch = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(trimmed);
  if (slashMatch) {
    const mm = slashMatch[1].padStart(2, '0');
    const dd = slashMatch[2].padStart(2, '0');
    const yyyy = slashMatch[3];
    return `${yyyy}-${mm}-${dd}`;
  }

  // Excel serial day number (1899-12-30 epoch)
  if (/^\d+(\.\d+)?$/.test(trimmed)) {
    const serial = Math.floor(Number(trimmed));
    if (serial > 1000 && serial < 90000) {
      const epochMs = Date.UTC(1899, 11, 30);
      const dt = new Date(epochMs + serial * 86_400_000);
      return dt.toISOString().slice(0, 10);
    }
  }

  return null;
}
