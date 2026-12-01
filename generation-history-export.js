function csvCell(value) {
  // Spreadsheet applications can interpret formula-like CSV text when opening the file.
  const text = /^\s*[=+@-]|^[\t\r\n]/.test(value) ? "'" + value : value;
  return '"' + text.replaceAll('"', '""') + '"';
}

function csvFile(rows) {
  const lines = rows.map(row => row.map(csvCell).join(','));
  return new Blob(['\uFEFF', lines.join('\r\n'), '\r\n'], { type: 'text/csv;charset=utf-8' });
}

async function workbookFile(rows, locale) {
  const { utils, writeXLSX } = await import('./public/vendor/sheetjs-0.20.3/xlsx.js');
  const workbook = utils.book_new();
  const sheetTitle = locale === 'zh-HK' ? '生成歷史' : 'Generation history';
  const samplesPerSheet = 1_048_576 - 1; // Reserve the first Excel row for column headers.
  const sheetCount = Math.max(1, Math.ceil((rows.length - 1) / samplesPerSheet));
  for (let index = 0; index < sheetCount; index++) {
    let sheetRows = rows;
    if (sheetCount > 1) {
      const start = 1 + index * samplesPerSheet;
      sheetRows = rows.slice(start, start + samplesPerSheet);
      sheetRows.unshift(rows[0]);
    }
    const sheet = utils.aoa_to_sheet(sheetRows, { dense: true });
    sheet['!cols'] = rows[0].map((_, column) => {
      const width = sheetRows.reduce((max, row) => Math.max(max, row[column].replace(/[^\x00-\xff]/g, '  ').length), 0);
      return { wch: Math.min(width + 2, 60) };
    });
    const title = index === 0 ? sheetTitle : sheetTitle + ' ' + (index + 1);
    utils.book_append_sheet(workbook, sheet, title);
  }
  const bytes = writeXLSX(workbook, { type: 'array', compression: true });
  return new Blob([bytes], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
}

export async function downloadGenerations(format, rows, locale) {
  if (format !== 'csv' && format !== 'xlsx') throw new Error('Unsupported history export format');
  const file = format === 'csv' ? csvFile(rows) : await workbookFile(rows, locale);
  const url = URL.createObjectURL(file);
  const link = document.createElement('a');
  link.href = url;
  link.download = 'hkid-generation-history-' + new Date().toISOString().slice(0, 10) + '.' + format;
  document.body.append(link);
  try {
    link.click();
  } finally {
    link.remove();
    // Leave time for the browser download to open the object URL.
    setTimeout(() => URL.revokeObjectURL(url), 30_000);
  }
}
