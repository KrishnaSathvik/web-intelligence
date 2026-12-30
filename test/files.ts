// Makes small real files in each format, so the tests don't need any from outside.
import { createCanvas, PDFDocument } from '@napi-rs/canvas';
import { Document, HeadingLevel, Packer, Paragraph, Table, TableCell, TableRow } from 'docx';
import { strToU8, zipSync } from 'fflate';

export type PriceRow = [string, string, string];
export const pricePdf = (year: string, rows: PriceRow[], terms: string[]) => {
  const d = new PDFDocument({ title: `Workshop price list ${year}`, author: 'Norrvik' });
  let c = d.beginPage(595, 842);
  c.fillStyle = '#1d2524';
  c.font = '700 26px Helvetica, Arial, sans-serif';
  c.fillText(`Workshop price list ${year}`, 56, 90);
  c.font = '12px Helvetica, Arial, sans-serif';
  c.fillText(`Norrvik, valid from January 1, ${year}. Prices are in dollars, before tax.`, 56, 116);
  let y = 160;
  c.font = '700 12px Helvetica, Arial, sans-serif';
  ['Repair', 'Time', 'Price'].forEach((h, i) => c.fillText(h, [56, 320, 460][i], y));
  c.font = '12px Helvetica, Arial, sans-serif';
  for (const r of rows) {
    y += 24;
    r.forEach((v, i) => c.fillText(v, [56, 320, 460][i], y));
  }
  d.endPage();
  c = d.beginPage(595, 842);
  c.fillStyle = '#1d2524';
  c.font = '700 20px Helvetica, Arial, sans-serif';
  c.fillText('Terms', 56, 90);
  c.font = '12px Helvetica, Arial, sans-serif';
  terms.forEach((t, i) => c.fillText(t, 56, 124 + i * 26));
  d.endPage();
  return Buffer.from(d.close());
};
export const PRICES_2026 = pricePdf(
  '2026',
  [
    ['Chair, new seat', '3 days', '$85'],
    ['Chair, loose joints', '2 days', '$60'],
    ['Table, sand and oil', '5 days', '$210'],
    ['Sofa, new cover', '14 days', '$640'],
    ['Stool, new leg', '2 days', '$45'],
  ],
  [
    'Bring the piece to the workshop on a weekday before 4 PM.',
    'Pick-up from your home costs $40 within 20 miles.',
    'Every repair is covered for one year.',
  ],
);
export const PRICES_2027 = pricePdf(
  '2027',
  [
    ['Chair, new seat', '3 days', '$92'],
    ['Chair, loose joints', '2 days', '$60'],
    ['Table, sand and oil', '6 days', '$225'],
    ['Sofa, new cover', '14 days', '$640'],
    ['Cabinet, new hinges', '2 days', '$55'],
  ],
  [
    'Bring the piece to the workshop on a weekday before 4 PM.',
    'Pick-up from your home costs $45 within 20 miles.',
    'Every repair is covered for two years.',
  ],
);
export const receiptPng = () => {
  const c = createCanvas(720, 420),
    x = c.getContext('2d');
  x.fillStyle = '#fff';
  x.fillRect(0, 0, 720, 420);
  x.fillStyle = '#111';
  x.font = '700 40px Helvetica, Arial, sans-serif';
  x.fillText('Harbor Hardware', 40, 80);
  x.font = '30px Helvetica, Arial, sans-serif';
  ['Wood glue          $8.50', 'Clamps, pair      $24.00', 'Total                 $32.50'].forEach((t, i) =>
    x.fillText(t, 40, 160 + i * 60),
  );
  return c.toBuffer('image/png');
};
export const wordFile = () =>
  Packer.toBuffer(
    new Document({
      sections: [
        {
          children: [
            new Paragraph({ text: 'Moving checklist', heading: HeadingLevel.HEADING_1 }),
            new Paragraph('Give notice on the old workshop by March 31.'),
            new Table({
              rows: [
                ['Task', 'Who', 'By'],
                ['Book the van', 'Ines', 'March 3'],
                ['Move the saws', 'Tomas', 'March 9'],
              ].map((r) => new TableRow({ children: r.map((t) => new TableCell({ children: [new Paragraph(t)] })) })),
            }),
          ],
        },
      ],
    }),
  );
export const slides = () =>
  Buffer.from(
    zipSync({
      '[Content_Types].xml': strToU8(
        '<?xml version="1.0"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="xml" ContentType="application/xml"/></Types>',
      ),
      'ppt/presentation.xml': strToU8(
        '<?xml version="1.0"?><p:presentation xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main"/>',
      ),
      ...Object.fromEntries(
        ['Spring plans', 'Open the second workshop in May'].map((t, i) => [
          `ppt/slides/slide${i + 1}.xml`,
          strToU8(
            `<?xml version="1.0"?><p:sld xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main"><p:cSld><p:spTree><p:sp><p:txBody><a:p><a:r><a:t>${t}</a:t></a:r></a:p></p:txBody></p:sp></p:spTree></p:cSld></p:sld>`,
          ),
        ]),
      ),
    }),
  );
