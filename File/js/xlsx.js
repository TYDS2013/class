/* ============================================================
 *  File/js/xlsx.js —— 本地 Excel(.xlsx/.xlsm) 读取与 .xlsx 模板生成
 *  纯浏览器原生能力（ZIP + XML + DecompressionStream/内置 inflate），
 *  不依赖任何网络、CDN 或第三方库。
 *  读取：第一个工作表 -> TSV 文本，复用现有 CSV/TSV 解析器。
 *  写入：生成仅含内联字符串的最小合法 .xlsx，用于下载示例模板。
 * ============================================================ */

function isXlsxFileName(name) {
    return /\.(xlsx|xlsm)$/i.test(String(name || ''));
}

function isLegacyXlsFileName(name) {
    return /\.xls$/i.test(String(name || ''));
}

/* ---------- 原始 DEFLATE 解压 ---------- */
function xlsxInflateRawFallback(data) {
    let bytePos = 0;
    let bitBuf = 0;
    let bitCnt = 0;
    const out = [];

    function bits(n) {
        while (bitCnt < n) {
            if (bytePos >= data.length) throw new Error('数据不完整');
            bitBuf |= data[bytePos++] << bitCnt;
            bitCnt += 8;
        }
        const v = bitBuf & ((1 << n) - 1);
        bitBuf >>>= n;
        bitCnt -= n;
        return v;
    }

    function buildHuffman(lengths) {
        let maxBits = 0;
        for (const l of lengths) if (l > maxBits) maxBits = l;
        if (maxBits === 0) return null;
        const blCount = new Array(maxBits + 1).fill(0);
        for (const l of lengths) if (l) blCount[l]++;
        const nextCode = new Array(maxBits + 1).fill(0);
        let code = 0;
        for (let bitsLen = 1; bitsLen <= maxBits; bitsLen++) {
            code = (code + blCount[bitsLen - 1]) << 1;
            nextCode[bitsLen] = code;
        }
        const table = new Map();
        for (let sym = 0; sym < lengths.length; sym++) {
            const len = lengths[sym];
            if (!len) continue;
            const c = nextCode[len]++;
            table.set((len << 16) | c, sym);
        }
        return { table, maxBits };
    }

    function decode(h) {
        if (!h) throw new Error('无效的哈夫曼表');
        let code = 0;
        for (let len = 1; len <= h.maxBits; len++) {
            code = (code << 1) | bits(1);
            const sym = h.table.get((len << 16) | code);
            if (sym !== undefined) return sym;
        }
        throw new Error('无效的哈夫曼编码');
    }

    let fixedLit = null;
    let fixedDist = null;
    function getFixed() {
        if (fixedLit) return;
        const lit = new Array(288);
        for (let i = 0; i <= 143; i++) lit[i] = 8;
        for (let i = 144; i <= 255; i++) lit[i] = 9;
        for (let i = 256; i <= 279; i++) lit[i] = 7;
        for (let i = 280; i <= 287; i++) lit[i] = 8;
        fixedLit = buildHuffman(lit);
        fixedDist = buildHuffman(new Array(32).fill(5));
    }

    const lengthBase = [3,4,5,6,7,8,9,10,11,13,15,17,19,23,27,31,35,43,51,59,67,83,99,115,131,163,195,227,258];
    const lengthExtra = [0,0,0,0,0,0,0,0,1,1,1,1,2,2,2,2,3,3,3,3,4,4,4,4,5,5,5,5,0];
    const distBase = [1,2,3,4,5,7,9,13,17,25,33,49,65,97,129,193,257,385,513,769,1025,1537,2049,3073,4097,6145,8193,12289,16385,24577];
    const distExtra = [0,0,0,0,1,1,2,2,3,3,4,4,5,5,6,6,7,7,8,8,9,9,10,10,11,11,12,12,13,13];
    const clOrder = [16,17,18,0,8,7,9,6,10,5,11,4,12,3,13,2,14,1,15];

    let last = false;
    while (!last) {
        last = bits(1) === 1;
        const type = bits(2);
        if (type === 0) {
            // stored：丢弃当前字节剩余位，跳到字节边界
            bitBuf = 0;
            bitCnt = 0;
            const len = data[bytePos] | (data[bytePos + 1] << 8);
            bytePos += 4;
            for (let i = 0; i < len; i++) {
                if (bytePos >= data.length) throw new Error('数据不完整');
                out.push(data[bytePos++]);
            }
        } else if (type === 1 || type === 2) {
            let litHuff;
            let distHuff;
            if (type === 1) {
                getFixed();
                litHuff = fixedLit;
                distHuff = fixedDist;
            } else {
                const hlit = bits(5) + 257;
                const hdist = bits(5) + 1;
                const hclen = bits(4) + 4;
                const clLens = new Array(19).fill(0);
                for (let i = 0; i < hclen; i++) clLens[clOrder[i]] = bits(3);
                const clHuff = buildHuffman(clLens);
                const lens = [];
                while (lens.length < hlit + hdist) {
                    const sym = decode(clHuff);
                    if (sym <= 15) lens.push(sym);
                    else if (sym === 16) {
                        const prev = lens.length ? lens[lens.length - 1] : 0;
                        const rep = bits(2) + 3;
                        for (let i = 0; i < rep; i++) lens.push(prev);
                    } else if (sym === 17) {
                        const rep = bits(3) + 3;
                        for (let i = 0; i < rep; i++) lens.push(0);
                    } else {
                        const rep = bits(7) + 11;
                        for (let i = 0; i < rep; i++) lens.push(0);
                    }
                }
                litHuff = buildHuffman(lens.slice(0, hlit));
                distHuff = buildHuffman(lens.slice(hlit));
            }
            while (true) {
                const sym = decode(litHuff);
                if (sym < 256) {
                    out.push(sym);
                } else if (sym === 256) {
                    break;
                } else {
                    const li = sym - 257;
                    if (li >= lengthBase.length) throw new Error('无效的长度编码');
                    const len = lengthBase[li] + (lengthExtra[li] ? bits(lengthExtra[li]) : 0);
                    const dsym = decode(distHuff);
                    if (dsym >= distBase.length) throw new Error('无效的距离编码');
                    const dist = distBase[dsym] + (distExtra[dsym] ? bits(distExtra[dsym]) : 0);
                    if (dist > out.length) throw new Error('无效的历史距离');
                    const start = out.length - dist;
                    for (let i = 0; i < len; i++) out.push(out[start + i]);
                }
            }
        } else {
            throw new Error('无效的压缩块类型');
        }
    }
    return new Uint8Array(out);
}

async function xlsxInflateRaw(data) {
    if (typeof DecompressionStream !== 'undefined') {
        try {
            const ds = new DecompressionStream('deflate-raw');
            const stream = new Blob([data]).stream().pipeThrough(ds);
            const ab = await new Response(stream).arrayBuffer();
            return new Uint8Array(ab);
        } catch (e) {
            // 某些环境不支持 deflate-raw 或解压失败，尝试内置 inflate
        }
    }
    try {
        return xlsxInflateRawFallback(data);
    } catch (e) {
        throw new Error('无法解压 Excel 文件（文件可能已损坏）');
    }
}

/* ---------- ZIP 读取 ---------- */
function xlsxReadZip(bytes) {
    const len = bytes.length;
    if (len < 22 || bytes[0] !== 0x50 || bytes[1] !== 0x4B) {
        throw new Error('不是有效的 .xlsx 文件（文件可能已加密、损坏或只是改了扩展名）');
    }
    const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    let eocd = -1;
    const min = Math.max(0, len - 22 - 65535);
    for (let i = len - 22; i >= min; i--) {
        if (view.getUint32(i, true) === 0x06054b50) {
            const commentLen = view.getUint16(i + 20, true);
            if (i + 22 + commentLen <= len) { eocd = i; break; }
        }
    }
    if (eocd < 0) throw new Error('Excel 文件结构损坏（找不到 ZIP 目录）');
    const total = view.getUint16(eocd + 10, true);
    const cdOffset = view.getUint32(eocd + 16, true);
    if (total === 0xFFFF || cdOffset === 0xFFFFFFFF) throw new Error('暂不支持 ZIP64 格式的超大 Excel 文件');
    const entries = new Map();
    const decoder = new TextDecoder('utf-8');
    let pos = cdOffset;
    for (let i = 0; i < total; i++) {
        if (pos + 46 > len || view.getUint32(pos, true) !== 0x02014b50) throw new Error('Excel 文件目录损坏');
        const method = view.getUint16(pos + 10, true);
        const compSize = view.getUint32(pos + 20, true);
        const nameLen = view.getUint16(pos + 28, true);
        const extraLen = view.getUint16(pos + 30, true);
        const commentLen = view.getUint16(pos + 32, true);
        const localOffset = view.getUint32(pos + 42, true);
        const name = decoder.decode(bytes.subarray(pos + 46, pos + 46 + nameLen)).replace(/^\/+/, '');
        entries.set(name, { method, compSize, localOffset });
        pos += 46 + nameLen + extraLen + commentLen;
    }
    return { bytes, view, entries };
}

async function xlsxReadEntry(zip, name) {
    const entry = zip.entries.get(name);
    if (!entry) return null;
    const { bytes, view } = zip;
    if (entry.localOffset + 30 > bytes.length || view.getUint32(entry.localOffset, true) !== 0x04034b50) {
        throw new Error('Excel 文件内容损坏');
    }
    const nameLen = view.getUint16(entry.localOffset + 26, true);
    const extraLen = view.getUint16(entry.localOffset + 28, true);
    const start = entry.localOffset + 30 + nameLen + extraLen;
    if (start + entry.compSize > bytes.length) throw new Error('Excel 文件内容不完整');
    const comp = bytes.subarray(start, start + entry.compSize);
    if (entry.method === 0) return comp.slice();
    if (entry.method === 8) return await xlsxInflateRaw(comp);
    throw new Error('不支持的 Excel 压缩方式');
}

async function xlsxReadText(zip, name) {
    const data = await xlsxReadEntry(zip, name);
    if (!data) return null;
    return new TextDecoder('utf-8').decode(data);
}

/* ---------- 工作表解析 ---------- */
function xlsxParseXml(text, label) {
    const doc = new DOMParser().parseFromString(text, 'application/xml');
    if (doc.documentElement && doc.documentElement.nodeName === 'parsererror') {
        throw new Error('Excel 内部 XML 解析失败：' + label);
    }
    const errors = doc.getElementsByTagName('parsererror');
    if (errors && errors.length) throw new Error('Excel 内部 XML 解析失败：' + label);
    return doc;
}

function xlsxCollectText(node) {
    if (!node) return '';
    const ts = node.getElementsByTagNameNS('*', 't');
    let text = '';
    for (let i = 0; i < ts.length; i++) text += ts[i].textContent || '';
    return text;
}

function xlsxColumnToIndex(letters) {
    let n = 0;
    const s = String(letters || '').toUpperCase();
    for (let i = 0; i < s.length; i++) n = n * 26 + (s.charCodeAt(i) - 64);
    return n - 1;
}

function xlsxCellText(cell, sharedStrings) {
    const t = cell.getAttribute('t') || 'n';
    if (t === 'inlineStr') {
        const is = cell.getElementsByTagNameNS('*', 'is')[0];
        return is ? xlsxCollectText(is) : '';
    }
    const vEl = cell.getElementsByTagNameNS('*', 'v')[0];
    const v = vEl ? (vEl.textContent || '') : '';
    if (t === 's') {
        const idx = parseInt(v, 10);
        return (Number.isFinite(idx) && sharedStrings[idx] != null) ? sharedStrings[idx] : '';
    }
    if (t === 'b') return v === '1' ? 'TRUE' : 'FALSE';
    if (t === 'str' || t === 'e' || t === 'd') return v;
    return v; // 数字（含公式缓存值）按原始文本返回
}

async function xlsxReadSharedStrings(zip) {
    const xml = await xlsxReadText(zip, 'xl/sharedStrings.xml');
    if (!xml) return [];
    const doc = xlsxParseXml(xml, 'sharedStrings.xml');
    const sis = doc.getElementsByTagNameNS('*', 'si');
    const out = [];
    for (let i = 0; i < sis.length; i++) out.push(xlsxCollectText(sis[i]));
    return out;
}

async function xlsxResolveFirstSheetPath(zip, doc) {
    const sheets = doc.getElementsByTagNameNS('*', 'sheet');
    if (!sheets || sheets.length === 0) throw new Error('Excel 中没有工作表');
    let rid = sheets[0].getAttribute('r:id') || '';
    if (!rid) {
        const attrs = sheets[0].attributes || [];
        for (let i = 0; i < attrs.length; i++) {
            if (attrs[i].localName === 'id' && /relationships/.test(attrs[i].namespaceURI || '')) { rid = attrs[i].value; break; }
        }
    }
    if (rid) {
        const relsXml = await xlsxReadText(zip, 'xl/_rels/workbook.xml.rels');
        if (relsXml) {
            const relsDoc = xlsxParseXml(relsXml, 'workbook.xml.rels');
            const rels = relsDoc.getElementsByTagNameNS('*', 'Relationship');
            for (let i = 0; i < rels.length; i++) {
                if (rels[i].getAttribute('Id') !== rid) continue;
                let target = rels[i].getAttribute('Target') || '';
                target = target.replace(/\\/g, '/');
                if (!target) break;
                if (target.startsWith('/')) return target.replace(/^\/+/, '');
                const parts = ('xl/' + target).split('/');
                const out = [];
                for (const part of parts) {
                    if (!part || part === '.') continue;
                    if (part === '..') out.pop(); else out.push(part);
                }
                return out.join('/');
            }
        }
    }
    return 'xl/worksheets/sheet1.xml';
}

async function xlsxFileToGrid(file) {
    if (!file) throw new Error('未选择文件');
    let buffer;
    try { buffer = await file.arrayBuffer(); } catch (e) { throw new Error('读取 Excel 文件失败'); }
    const zip = xlsxReadZip(new Uint8Array(buffer));
    const workbookXml = await xlsxReadText(zip, 'xl/workbook.xml');
    if (!workbookXml) throw new Error('不是有效的 Excel(.xlsx) 文件');
    const workbookDoc = xlsxParseXml(workbookXml, 'workbook.xml');
    const sheetPath = await xlsxResolveFirstSheetPath(zip, workbookDoc);
    const sheetXml = await xlsxReadText(zip, sheetPath);
    if (!sheetXml) throw new Error('Excel 中找不到可读取的工作表');
    const sharedStrings = await xlsxReadSharedStrings(zip);
    const sheetDoc = xlsxParseXml(sheetXml, 'worksheet');
    const sheetData = sheetDoc.getElementsByTagNameNS('*', 'sheetData')[0];
    if (!sheetData) return [];
    const rows = sheetData.getElementsByTagNameNS('*', 'row');
    const rowMap = new Map();
    let maxRow = 0;
    let maxCol = 0;
    let lastRowNum = 0;
    for (let i = 0; i < rows.length; i++) {
        const row = rows[i];
        let rowNum = parseInt(row.getAttribute('r'), 10);
        if (!Number.isFinite(rowNum) || rowNum <= 0) rowNum = lastRowNum + 1;
        lastRowNum = rowNum;
        const cells = row.getElementsByTagNameNS('*', 'c');
        let autoCol = 0;
        let cellMap = rowMap.get(rowNum);
        if (!cellMap) { cellMap = new Map(); rowMap.set(rowNum, cellMap); }
        for (let j = 0; j < cells.length; j++) {
            const c = cells[j];
            const ref = c.getAttribute('r') || '';
            const m = /^([A-Za-z]+)(\d+)$/.exec(ref);
            const col = m ? xlsxColumnToIndex(m[1]) : autoCol;
            autoCol = col + 1;
            const text = xlsxCellText(c, sharedStrings);
            if (text !== '') {
                cellMap.set(col, text);
                if (rowNum > maxRow) maxRow = rowNum;
                if (col + 1 > maxCol) maxCol = col + 1;
            }
        }
    }
    if (maxRow === 0 || maxCol === 0) return [];
    const grid = [];
    for (let r = 1; r <= maxRow; r++) {
        const arr = new Array(maxCol).fill('');
        const cellMap = rowMap.get(r);
        if (cellMap) cellMap.forEach((v, c) => { if (c < maxCol) arr[c] = v; });
        grid.push(arr);
    }
    while (grid.length && grid[grid.length - 1].every(v => v === '')) grid.pop();
    return grid;
}

function xlsxGridToTsv(grid) {
    return grid.map(row => row.map(cell => String(cell == null ? '' : cell).replace(/[\t\r\n]+/g, ' ')).join('\t')).join('\n');
}

async function xlsxFileToTsv(file) {
    const grid = await xlsxFileToGrid(file);
    return xlsxGridToTsv(grid);
}

/* ---------- 通用表格文件读取入口（Excel / CSV / TSV / TXT） ---------- */
async function readTableFile(file) {
    if (!file) throw new Error('未选择文件');
    const name = file.name || '';
    if (isXlsxFileName(name)) {
        try {
            return await xlsxFileToTsv(file);
        } catch (e) {
            throw new Error(e && e.message ? e.message : '无法读取 Excel 文件');
        }
    }
    if (isLegacyXlsFileName(name)) {
        throw new Error('暂不支持旧版 .xls 二进制格式，请在 Excel/WPS 中另存为 .xlsx 或 CSV 后再导入');
    }
    return await readFileAsText(file);
}

/* ---------- 生成 .xlsx（用于下载示例模板） ---------- */
const XLSX_CRC_TABLE = (function () {
    const t = new Uint32Array(256);
    for (let n = 0; n < 256; n++) {
        let c = n;
        for (let k = 0; k < 8; k++) c = (c & 1) ? (0xEDB88320 ^ (c >>> 1)) : (c >>> 1);
        t[n] = c >>> 0;
    }
    return t;
})();

function xlsxCrc32(bytes) {
    let c = 0xFFFFFFFF;
    for (let i = 0; i < bytes.length; i++) c = XLSX_CRC_TABLE[(c ^ bytes[i]) & 0xFF] ^ (c >>> 8);
    return (c ^ 0xFFFFFFFF) >>> 0;
}

function xlsxEscapeXml(text) {
    return String(text == null ? '' : text)
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&apos;');
}

function xlsxColName(index) {
    let s = '';
    let n = index;
    do {
        s = String.fromCharCode(65 + (n % 26)) + s;
        n = Math.floor(n / 26) - 1;
    } while (n >= 0);
    return s;
}

function xlsxZipStore(entries) {
    const enc = new TextEncoder();
    const d = new Date();
    const dosTime = ((d.getHours() & 31) << 11) | ((d.getMinutes() & 63) << 5) | ((d.getSeconds() >> 1) & 31);
    const dosDate = (((d.getFullYear() - 1980) & 127) << 9) | (((d.getMonth() + 1) & 15) << 5) | (d.getDate() & 31);
    const localParts = [];
    const centralParts = [];
    let offset = 0;
    for (const entry of entries) {
        const nameBytes = enc.encode(entry.name);
        const data = entry.data;
        const crc = xlsxCrc32(data);
        const local = new Uint8Array(30 + nameBytes.length);
        const lv = new DataView(local.buffer);
        lv.setUint32(0, 0x04034b50, true);
        lv.setUint16(4, 20, true);
        lv.setUint16(6, 0x0800, true);
        lv.setUint16(8, 0, true); // 存储（不压缩）
        lv.setUint16(10, dosTime, true);
        lv.setUint16(12, dosDate, true);
        lv.setUint32(14, crc, true);
        lv.setUint32(18, data.length, true);
        lv.setUint32(22, data.length, true);
        lv.setUint16(26, nameBytes.length, true);
        lv.setUint16(28, 0, true);
        local.set(nameBytes, 30);
        localParts.push(local, data);

        const central = new Uint8Array(46 + nameBytes.length);
        const cv = new DataView(central.buffer);
        cv.setUint32(0, 0x02014b50, true);
        cv.setUint16(4, 20, true);
        cv.setUint16(6, 20, true);
        cv.setUint16(8, 0x0800, true);
        cv.setUint16(10, 0, true);
        cv.setUint16(12, dosTime, true);
        cv.setUint16(14, dosDate, true);
        cv.setUint32(16, crc, true);
        cv.setUint32(20, data.length, true);
        cv.setUint32(24, data.length, true);
        cv.setUint16(28, nameBytes.length, true);
        cv.setUint16(30, 0, true);
        cv.setUint16(32, 0, true);
        cv.setUint16(34, 0, true);
        cv.setUint16(36, 0, true);
        cv.setUint32(38, 0, true);
        cv.setUint32(42, offset, true);
        central.set(nameBytes, 46);
        centralParts.push(central);
        offset += local.length + data.length;
    }
    const cdSize = centralParts.reduce((sum, p) => sum + p.length, 0);
    const eocd = new Uint8Array(22);
    const ev = new DataView(eocd.buffer);
    ev.setUint32(0, 0x06054b50, true);
    ev.setUint16(4, 0, true);
    ev.setUint16(6, 0, true);
    ev.setUint16(8, entries.length, true);
    ev.setUint16(10, entries.length, true);
    ev.setUint32(12, cdSize, true);
    ev.setUint32(16, offset, true);
    ev.setUint16(20, 0, true);
    const all = [...localParts, ...centralParts, eocd];
    const total = all.reduce((sum, p) => sum + p.length, 0);
    const out = new Uint8Array(total);
    let pos = 0;
    for (const part of all) { out.set(part, pos); pos += part.length; }
    return out;
}

function xlsxBuildBytes(sheets) {
    if (!Array.isArray(sheets) || sheets.length === 0) throw new Error('没有可写入的工作表');
    const enc = new TextEncoder();
    const nsMain = 'http://schemas.openxmlformats.org/spreadsheetml/2006/main';
    const nsRel = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';
    const nsPkgRel = 'http://schemas.openxmlformats.org/package/2006/relationships';
    const nsContent = 'http://schemas.openxmlformats.org/package/2006/content-types';
    const relTypeOffice = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument';
    const relTypeSheet = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet';
    const usedNames = new Set();
    const safeSheets = sheets.map((s, i) => {
        let name = String((s && s.name) || ('Sheet' + (i + 1))).replace(/[\\\/\?\*\:\[\]]/g, '_').slice(0, 31) || ('Sheet' + (i + 1));
        let base = name; let n = 2;
        while (usedNames.has(name)) { name = (base.slice(0, 28) + '_' + n).slice(0, 31); n++; }
        usedNames.add(name);
        return { name, rows: Array.isArray(s.rows) ? s.rows : [] };
    });
    let contentOverrides = '<Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>';
    let workbookSheets = '';
    let wbRels = '';
    const entries = [];
    safeSheets.forEach((sheet, i) => {
        const idx = i + 1;
        contentOverrides += `<Override PartName="/xl/worksheets/sheet${idx}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`;
        workbookSheets += `<sheet name="${xlsxEscapeXml(sheet.name)}" sheetId="${idx}" r:id="rId${idx}"/>`;
        wbRels += `<Relationship Id="rId${idx}" Type="${relTypeSheet}" Target="worksheets/sheet${idx}.xml"/>`;
        let rowsXml = '';
        sheet.rows.forEach((row, rIdx) => {
            if (!Array.isArray(row)) return;
            let cellsXml = '';
            row.forEach((value, cIdx) => {
                if (value === null || value === undefined || value === '') return;
                const ref = xlsxColName(cIdx) + (rIdx + 1);
                if (typeof value === 'number' && Number.isFinite(value)) {
                    cellsXml += `<c r="${ref}"><v>${value}</v></c>`;
                } else {
                    cellsXml += `<c r="${ref}" t="inlineStr"><is><t xml:space="preserve">${xlsxEscapeXml(value)}</t></is></c>`;
                }
            });
            if (cellsXml) rowsXml += `<row r="${rIdx + 1}">${cellsXml}</row>`;
        });
        const sheetXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\r\n<worksheet xmlns="${nsMain}"><sheetData>${rowsXml}</sheetData></worksheet>`;
        entries.push({ name: `xl/worksheets/sheet${idx}.xml`, data: enc.encode(sheetXml) });
    });
    const contentTypes = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\r\n<Types xmlns="${nsContent}"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/>${contentOverrides}</Types>`;
    const rootRels = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\r\n<Relationships xmlns="${nsPkgRel}"><Relationship Id="rId1" Type="${relTypeOffice}" Target="xl/workbook.xml"/></Relationships>`;
    const workbookXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\r\n<workbook xmlns="${nsMain}" xmlns:r="${nsRel}"><sheets>${workbookSheets}</sheets></workbook>`;
    const workbookRels = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\r\n<Relationships xmlns="${nsPkgRel}">${wbRels}</Relationships>`;
    entries.unshift(
        { name: '[Content_Types].xml', data: enc.encode(contentTypes) },
        { name: '_rels/.rels', data: enc.encode(rootRels) },
        { name: 'xl/workbook.xml', data: enc.encode(workbookXml) },
        { name: 'xl/_rels/workbook.xml.rels', data: enc.encode(workbookRels) }
    );
    return xlsxZipStore(entries);
}

function buildXlsxBlob(sheets) {
    const bytes = xlsxBuildBytes(sheets);
    return new Blob([bytes], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
}
