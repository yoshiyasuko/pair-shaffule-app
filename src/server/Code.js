// =============================================
// Retrieve SPREADSHEET_ID from script properties
// Setup: GAS Editor → Project Settings → Script Properties
// =============================================
function getSpreadsheetId_() {
  const id = PropertiesService.getScriptProperties().getProperty('SPREADSHEET_ID');
  if (!id) {
    throw new Error('スクリプトプロパティに「SPREADSHEET_ID」が設定されていません');
  }
  return id;
}

/**
 * Web App entry point
 */
function doGet() {
  return HtmlService.createTemplateFromFile('client/Index')
    .evaluate()
    .setTitle('ペアリング抽選会')
    .addMetaTag('viewport', 'width=device-width, initial-scale=1');
}

/**
 * Helper to include CSS/JS within HTML templates
 */
function include(filename) {
  return HtmlService.createHtmlOutputFromFile(filename).getContent();
}

/**
 * Return the spreadsheet URL
 */
function getSpreadsheetUrl() {
  return 'https://docs.google.com/spreadsheets/d/' + getSpreadsheetId_();
}

/**
 * Fetch employee list from the spreadsheet
 */
/**
 * Export pair results to a new spreadsheet copied from template
 */
function exportPairsToSpreadsheet(pairsData) {
  try {
    var templateId = PropertiesService.getScriptProperties().getProperty('EXPORT_TEMPLATE_SPREADSHEET_ID');
    if (!templateId) {
      throw new Error('スクリプトプロパティに「EXPORT_TEMPLATE_SPREADSHEET_ID」が設定されていません');
    }

    var ss = SpreadsheetApp.openById(templateId);

    // Find template sheet (name starts with 【テンプレ】)
    var templateSheet = null;
    var sheets = ss.getSheets();
    for (var s = 0; s < sheets.length; s++) {
      if (sheets[s].getName().indexOf('【テンプレ】') === 0) {
        templateSheet = sheets[s];
        break;
      }
    }
    if (!templateSheet) {
      throw new Error('「【テンプレ】」で始まるシートが見つかりません');
    }

    // Build sheet name covering current and next month
    // Same year: "26年6-7月" / Year crossing: "26年12月-27年1月"
    var now = new Date();
    var month = now.getMonth() + 1; // 1-based
    var year = now.getFullYear();
    var yy = String(year).slice(-2);
    var baseSheetName;
    if (month === 12) {
      var nextYy = String(year + 1).slice(-2);
      baseSheetName = yy + '年12月-' + nextYy + '年1月';
    } else {
      baseSheetName = yy + '年' + month + '-' + (month + 1) + '月';
    }

    // Check for duplicate sheet names
    var finalSheetName = baseSheetName;
    var suffix = 2;
    while (ss.getSheetByName(finalSheetName)) {
      finalSheetName = baseSheetName + '-' + suffix;
      suffix++;
    }

    // Copy template sheet within the same spreadsheet
    var sheet = templateSheet.copyTo(ss);
    sheet.setName(finalSheetName);

    // Move to the leftmost position
    ss.setActiveSheet(sheet);
    ss.moveActiveSheet(1);

    // Find header row containing 執筆者1 / 執筆者2 (header is not always on row 1)
    var headerSearchRows = Math.min(5, sheet.getLastRow());
    var headerRows = sheet.getRange(1, 1, headerSearchRows, sheet.getLastColumn()).getValues();
    var headerRow = -1;
    var author1Col = -1;
    var author2Col = -1;
    for (var r = 0; r < headerRows.length; r++) {
      var c1 = -1;
      var c2 = -1;
      for (var i = 0; i < headerRows[r].length; i++) {
        var h = String(headerRows[r][i]).trim();
        if (h === '執筆者1') c1 = i + 1; // 1-based
        if (h === '執筆者2') c2 = i + 1;
      }
      if (c1 !== -1 && c2 !== -1) {
        headerRow = r + 1; // 1-based
        author1Col = c1;
        author2Col = c2;
        break;
      }
    }
    if (headerRow === -1) {
      throw new Error('テンプレートシートに「執筆者1」「執筆者2」ヘッダーが見つかりません');
    }

    // Build one row per pair: [author1, author2] (solo → author2 is '-')
    var author1Values = [];
    var author2Values = [];
    for (var j = 0; j < pairsData.length; j++) {
      var pair = pairsData[j];
      author1Values.push([pair.names[0]]);
      author2Values.push([pair.solo ? '-' : pair.names[1]]);
    }

    // Write below header (組 column is auto-numbered by the sheet, leave it untouched)
    if (author1Values.length > 0) {
      var startRow = headerRow + 1;
      sheet.getRange(startRow, author1Col, author1Values.length, 1).setValues(author1Values);
      sheet.getRange(startRow, author2Col, author2Values.length, 1).setValues(author2Values);
    }

    return ss.getUrl() + '#gid=' + sheet.getSheetId();
  } catch (e) {
    throw new Error('スプレッドシートへの出力に失敗しました: ' + e.message);
  }
}

/**
 * Fetch employee list from the spreadsheet
 */
function getEmployeeList() {
  try {
    const ss = SpreadsheetApp.openById(getSpreadsheetId_());
    const sheet = ss.getSheetByName('Members');
    if (!sheet) {
      throw new Error('シート「Members」が見つかりません');
    }
    const lastRow = sheet.getLastRow();
    if (lastRow < 2) {
      return [];
    }
    const data = sheet.getRange(2, 1, lastRow - 1, 2).getValues();
    return data
      .filter(row => row[0] === true)
      .map(row => row[1].toString().trim())
      .filter(name => name.length > 0);
  } catch (e) {
    throw new Error('メンバーリストの取得に失敗しました: ' + e.message);
  }
}
