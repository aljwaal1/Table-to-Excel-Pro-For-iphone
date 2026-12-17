(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.TableWorkbook = factory();
})(globalThis, function () {
  'use strict';
  function typed(value) {
    const s = String(value ?? '');
    const normalized = s.trim()
      .replace(/[٠-٩]/g, d => '٠١٢٣٤٥٦٧٨٩'.indexOf(d))
      .replace(/[۰-۹]/g, d => '۰۱۲۳۴۵۶۷۸۹'.indexOf(d))
      .replace(/٫/g, '.').replace(/٬/g, ',');
    if (/^\d{4}-\d{2}-\d{2}$/.test(normalized) && normalized >= '1900-03-01') {
      const date = new Date(normalized + 'T00:00:00.000Z');
      if (Number.isFinite(+date) && date.toISOString().slice(0, 10) === normalized) return date;
    }
    if (/^-?(?:0|[1-9]\d*|[1-9]\d{0,2}(?:,\d{3})+)(?:\.\d+)?$/.test(normalized)
        && normalized.replace(/[^0-9]/g, '').length <= 15) {
      // A single comma can be a decimal separator. Convert grouping only when unambiguous.
      if (/^[-]?\d{1,3},\d{3}$/.test(normalized) && !s.includes('٬')) return s;
      const number = Number(normalized.replace(/,/g, ''));
      if (Number.isFinite(number)) return number;
    }
    return s;
  }
  function sheetName(raw, index, used) {
    const trim = (value, n) => Array.from(value).reduce((out, ch) => out.length + ch.length <= n && out.length < n ? out + ch : out, '');
    let name = String(raw ?? '').slice(0, 120).replace(/[\x00-\x1f\x7f*?:/\\\[\]]/g, ' ').trim().replace(/^'+|'+$/g, '').trim();
    if (!name || /^history$/i.test(name)) name = 'Table ' + (index + 1);
    let candidate = trim(name, 31).trim().replace(/'+$/g, '');
    for (let i = 2; used.has(candidate.toLowerCase()); i++) {
      const tail = ' (' + i + ')';
      candidate = trim(name, 31 - tail.length).trimEnd() + tail;
    }
    used.add(candidate.toLowerCase());
    return candidate;
  }
  function build(ExcelJS, sheets, {allText = false, totals = false, direction = 'auto'} = {}) {
    if (!ExcelJS?.Workbook) throw new Error('ExcelJS is unavailable');
    if (!Array.isArray(sheets) || !sheets.length || sheets.length > 30) throw new RangeError('Invalid sheet count');
    const workbook = new ExcelJS.Workbook(), used = new Set();
    let cells = 0;
    sheets.forEach(({name, rows, textColumns}, index) => {
      if (!Array.isArray(rows) || !rows.length || rows.length > 10000) throw new RangeError('Invalid row count');
      let cols = 0, rtl = direction === 'rtl';
      for (const row of rows) {
        if (!Array.isArray(row) || row.length > 256) throw new RangeError('Invalid column count');
        cols = Math.max(cols, row.length);
        for (const v of row) {
          const s = String(v ?? '');
          if (s.length > 32767) throw new RangeError('Cell text is too long for Excel');
          if (direction === 'auto' && !rtl && /[\u0600-\u06ff\u0750-\u077f\u08a0-\u08ff]/.test(s)) rtl = true;
        }
      }
      cells += cols * rows.length;
      if (!cols || cells > 200000) throw new RangeError('Workbook is too large');
      const ws = workbook.addWorksheet(sheetName(name, index, used), {views:[{state:'frozen',ySplit:1,rightToLeft:rtl}]});
      const locked = new Set(Array.isArray(textColumns) ? textColumns.filter(c=>Number.isInteger(c) && c>=0 && c<cols) : []);
      const width = Array(cols).fill(12), kinds = Array(cols).fill(0), sums = Array(cols).fill(0);
      rows.forEach((row, r) => {
        const excelRow = ws.getRow(r + 1);
        for (let c = 0; c < cols; c++) {
          const s = String(row[c] ?? '');
          const value = r && !allText && !locked.has(c) ? typed(s) : s;
          const cell = excelRow.getCell(c + 1);
          if (s !== '') cell.value = value;
          if (value instanceof Date) cell.numFmt = 'yyyy-mm-dd';
          width[c] = Math.max(width[c], Math.min(52, Math.max(...s.slice(0, 120).split('\n').map(x => x.length)) + 4));
          if (r && s.trim()) {
            kinds[c] |= typeof value === 'number' ? 1 : 2;
            if (typeof value === 'number') sums[c] += value;
          }
          if (!r) {
            cell.font = {bold:true,color:{argb:'FFFFFFFF'}};
            cell.fill = {type:'pattern',pattern:'solid',fgColor:{argb:'FF12594D'}};
            cell.alignment = {horizontal:rtl?'right':'left',vertical:'middle',wrapText:true};
          }
        }
      });
      ws.getRow(1).height = 26;
      ws.autoFilter = {from:{row:1,column:1},to:{row:rows.length,column:cols}};
      width.forEach((n,c)=>{ws.getColumn(c + 1).width=n});
      if (totals && !allText && kinds.includes(1)) {
        const footer = ws.getRow(rows.length + 1);
        kinds.forEach((kind,c)=>{
          if (kind === 1) {
            const col = ws.getColumn(c + 1).letter;
            footer.getCell(c + 1).value = {formula:'SUM(' + col + '2:' + col + rows.length + ')',result:sums[c]};
          } else if (!c) footer.getCell(1).value = rtl ? 'الإجمالي' : 'Total';
        });
        footer.font = {bold:true};
        workbook.calcProperties.fullCalcOnLoad = true;
      }
    });
    return workbook;
  }
  return {build, typed};
});
