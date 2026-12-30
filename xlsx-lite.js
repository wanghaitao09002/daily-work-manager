(function (global) {
  const encoder = new TextEncoder();
  const decoder = new TextDecoder("utf-8");

  function crc32(bytes) {
    let crc = 0xffffffff;
    for (let i = 0; i < bytes.length; i += 1) {
      crc ^= bytes[i];
      for (let j = 0; j < 8; j += 1) {
        crc = (crc >>> 1) ^ (crc & 1 ? 0xedb88320 : 0);
      }
    }
    return (crc ^ 0xffffffff) >>> 0;
  }

  function u16(value) {
    return [value & 255, (value >>> 8) & 255];
  }

  function u32(value) {
    return [value & 255, (value >>> 8) & 255, (value >>> 16) & 255, (value >>> 24) & 255];
  }

  function concat(parts) {
    const size = parts.reduce((sum, part) => sum + part.length, 0);
    const out = new Uint8Array(size);
    let offset = 0;
    parts.forEach((part) => {
      out.set(part, offset);
      offset += part.length;
    });
    return out;
  }

  function xmlEscape(value) {
    return String(value == null ? "" : value)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function colName(index) {
    let n = index + 1;
    let name = "";
    while (n > 0) {
      const rem = (n - 1) % 26;
      name = String.fromCharCode(65 + rem) + name;
      n = Math.floor((n - 1) / 26);
    }
    return name;
  }

  function zipStore(files) {
    const locals = [];
    const centrals = [];
    let offset = 0;
    files.forEach((file) => {
      const nameBytes = encoder.encode(file.name);
      const data = typeof file.data === "string" ? encoder.encode(file.data) : file.data;
      const crc = crc32(data);
      const local = concat([
        new Uint8Array([0x50, 0x4b, 0x03, 0x04, 20, 0, 0, 0, 0, 0, 0, 0, 0, 0]),
        new Uint8Array(u32(crc)),
        new Uint8Array(u32(data.length)),
        new Uint8Array(u32(data.length)),
        new Uint8Array(u16(nameBytes.length)),
        new Uint8Array(u16(0)),
        nameBytes,
        data
      ]);
      const central = concat([
        new Uint8Array([0x50, 0x4b, 0x01, 0x02, 20, 0, 20, 0, 0, 0, 0, 0, 0, 0, 0, 0]),
        new Uint8Array(u32(crc)),
        new Uint8Array(u32(data.length)),
        new Uint8Array(u32(data.length)),
        new Uint8Array(u16(nameBytes.length)),
        new Uint8Array(u16(0)),
        new Uint8Array(u16(0)),
        new Uint8Array(u16(0)),
        new Uint8Array(u16(0)),
        new Uint8Array(u32(0)),
        new Uint8Array(u32(offset)),
        nameBytes
      ]);
      locals.push(local);
      centrals.push(central);
      offset += local.length;
    });
    const centralDir = concat(centrals);
    const end = concat([
      new Uint8Array([0x50, 0x4b, 0x05, 0x06, 0, 0, 0, 0]),
      new Uint8Array(u16(files.length)),
      new Uint8Array(u16(files.length)),
      new Uint8Array(u32(centralDir.length)),
      new Uint8Array(u32(offset)),
      new Uint8Array(u16(0))
    ]);
    return concat(locals.concat([centralDir, end]));
  }

  function readU16(view, offset) {
    return view.getUint16(offset, true);
  }

  function readU32(view, offset) {
    return view.getUint32(offset, true);
  }

  async function inflate(bytes) {
    if (typeof DecompressionStream === "function") {
      const stream = new Blob([bytes]).stream().pipeThrough(new DecompressionStream("deflate-raw"));
      return new Uint8Array(await new Response(stream).arrayBuffer());
    }
    throw new Error("当前浏览器无法解压 Excel 文件");
  }

  async function unzip(buffer) {
    const bytes = buffer instanceof Uint8Array ? buffer : new Uint8Array(buffer);
    const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    let end = bytes.length - 22;
    while (end >= 0 && readU32(view, end) !== 0x06054b50) end -= 1;
    if (end < 0) throw new Error("不是有效的 Excel 文件");
    const count = readU16(view, end + 10);
    let cursor = readU32(view, end + 16);
    const files = {};
    for (let i = 0; i < count; i += 1) {
      if (readU32(view, cursor) !== 0x02014b50) throw new Error("Excel 文件目录损坏");
      const method = readU16(view, cursor + 10);
      const compressed = readU32(view, cursor + 20);
      const nameLen = readU16(view, cursor + 28);
      const extraLen = readU16(view, cursor + 30);
      const commentLen = readU16(view, cursor + 32);
      const localOffset = readU32(view, cursor + 42);
      const name = decoder.decode(bytes.slice(cursor + 46, cursor + 46 + nameLen));
      const localNameLen = readU16(view, localOffset + 26);
      const localExtraLen = readU16(view, localOffset + 28);
      const dataStart = localOffset + 30 + localNameLen + localExtraLen;
      const packed = bytes.slice(dataStart, dataStart + compressed);
      files[name] = method === 0 ? packed : await inflate(packed);
      cursor += 46 + nameLen + extraLen + commentLen;
    }
    return files;
  }

  function sheetXml(rows) {
    const body = rows.map((row, rowIndex) => {
      const cells = row.map((cell, colIndex) => {
        const ref = colName(colIndex) + (rowIndex + 1);
        return `<c r="${ref}" t="inlineStr"><is><t xml:space="preserve">${xmlEscape(cell)}</t></is></c>`;
      }).join("");
      return `<row r="${rowIndex + 1}">${cells}</row>`;
    }).join("");
    return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetData>${body}</sheetData></worksheet>`;
  }

  function writeXlsx(rows, sheetName) {
    const name = sheetName || "任务清单";
    const files = [
      { name: "[Content_Types].xml", data: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
<Default Extension="xml" ContentType="application/xml"/>
<Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>
<Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>
</Types>` },
      { name: "_rels/.rels", data: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/>
</Relationships>` },
      { name: "xl/workbook.xml", data: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">
<sheets><sheet name="${xmlEscape(name)}" sheetId="1" r:id="rId1"/></sheets>
</workbook>` },
      { name: "xl/_rels/workbook.xml.rels", data: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/>
</Relationships>` },
      { name: "xl/worksheets/sheet1.xml", data: sheetXml(rows) }
    ];
    return new Blob([zipStore(files)], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" });
  }

  function decodeXml(text) {
    return String(text || "")
      .replace(/&lt;/g, "<")
      .replace(/&gt;/g, ">")
      .replace(/&quot;/g, '"')
      .replace(/&apos;/g, "'")
      .replace(/&amp;/g, "&");
  }

  function parseSharedStrings(xml) {
    if (!xml) return [];
    const items = [];
    const blocks = xml.match(/<si[\s\S]*?<\/si>/g) || [];
    blocks.forEach((block) => {
      const texts = Array.from(block.matchAll(/<t[^>]*>([\s\S]*?)<\/t>/g)).map((match) => decodeXml(match[1]));
      items.push(texts.join(""));
    });
    return items;
  }

  function cellValue(cellXml, shared) {
    const type = (cellXml.match(/\st="([^"]+)"/) || [])[1] || "";
    if (type === "inlineStr") {
      const texts = Array.from(cellXml.matchAll(/<t[^>]*>([\s\S]*?)<\/t>/g)).map((match) => decodeXml(match[1]));
      return texts.join("");
    }
    const raw = (cellXml.match(/<v[^>]*>([\s\S]*?)<\/v>/) || [])[1];
    if (raw == null) return "";
    if (type === "s") return shared[Number(raw)] || "";
    return decodeXml(raw);
  }

  function colIndex(ref) {
    const letters = String(ref || "").replace(/[0-9]/g, "");
    let n = 0;
    for (let i = 0; i < letters.length; i += 1) n = n * 26 + (letters.charCodeAt(i) - 64);
    return Math.max(0, n - 1);
  }

  async function readXlsx(buffer) {
    const files = await unzip(buffer);
    const sheetName = Object.keys(files).find((name) => /xl\/worksheets\/sheet1\.xml$/i.test(name))
      || Object.keys(files).find((name) => /xl\/worksheets\/sheet[^/]+\.xml$/i.test(name));
    if (!sheetName) throw new Error("Excel 里没有工作表");
    const sharedName = Object.keys(files).find((name) => /xl\/sharedStrings\.xml$/i.test(name));
    const shared = parseSharedStrings(sharedName ? decoder.decode(files[sharedName]) : "");
    const xml = decoder.decode(files[sheetName]);
    const rows = [];
    const rowBlocks = xml.match(/<row[\s\S]*?<\/row>/g) || [];
    rowBlocks.forEach((rowXml) => {
      const row = [];
      const cells = rowXml.match(/<c[\s\S]*?<\/c>/g) || [];
      cells.forEach((cellXml) => {
        const ref = (cellXml.match(/\sr="([^"]+)"/) || [])[1] || "";
        const index = ref ? colIndex(ref) : row.length;
        row[index] = cellValue(cellXml, shared);
      });
      rows.push(Array.from(row, (cell) => (cell == null ? "" : String(cell))));
    });
    return rows;
  }

  global.XLSXLite = { writeXlsx, readXlsx };
})(window);
