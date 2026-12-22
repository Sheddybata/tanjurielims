import QRCode from "qrcode";
import { buildVerifyUrl, type StaffIdCardData } from "@/app/components/staff-id-card";

// Standard CR80 Portrait ID Card at 300 DPI: 54mm x 85.6mm = 638px x 1011px
export const ID_CARD_WIDTH = 638;
export const ID_CARD_HEIGHT = 1011;

function loadImage(src: string): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = src;
  });
}

function roundedRectPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function drawCoverImage(
  ctx: CanvasRenderingContext2D,
  img: HTMLImageElement,
  x: number,
  y: number,
  w: number,
  h: number
) {
  const imgRatio = img.width / img.height;
  const boxRatio = w / h;
  let sx = 0;
  let sy = 0;
  let sw = img.width;
  let sh = img.height;

  if (imgRatio > boxRatio) {
    sw = img.height * boxRatio;
    sx = (img.width - sw) / 2;
  } else {
    sh = img.width / boxRatio;
    // Slight top bias so faces/heads stay centered
    sy = Math.max(0, (img.height - sh) * 0.18);
  }
  ctx.drawImage(img, sx, sy, sw, sh, x, y, w, h);
}

function fitText(ctx: CanvasRenderingContext2D, text: string, maxWidth: number) {
  if (ctx.measureText(text).width <= maxWidth) return text;
  let out = text;
  while (out.length > 3 && ctx.measureText(`${out}…`).width > maxWidth) {
    out = out.slice(0, -1);
  }
  return `${out}…`;
}

function wrapLines(ctx: CanvasRenderingContext2D, text: string, maxWidth: number): string[] {
  const words = text.trim().split(/\s+/);
  const lines: string[] = [];
  let current = "";
  for (const word of words) {
    const candidate = current ? `${current} ${word}` : word;
    if (ctx.measureText(candidate).width <= maxWidth) {
      current = candidate;
    } else {
      if (current) lines.push(current);
      current = word;
    }
  }
  if (current) lines.push(current);
  return lines;
}

function drawQrCode(
  ctx: CanvasRenderingContext2D,
  value: string,
  x: number,
  y: number,
  sizePx: number
) {
  const qr = QRCode.create(value, { errorCorrectionLevel: "M" });
  const count = qr.modules.size;
  const quiet = 2;
  const total = count + quiet * 2;
  const cell = sizePx / total;

  // Crisp white backing box + subtle border
  ctx.fillStyle = "#ffffff";
  ctx.strokeStyle = "#cbd5e1";
  ctx.lineWidth = 2;
  roundedRectPath(ctx, x - 8, y - 8, sizePx + 16, sizePx + 16, 12);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = "#0b192c";
  for (let row = 0; row < count; row += 1) {
    for (let col = 0; col < count; col += 1) {
      if (qr.modules.get(col, row)) {
        ctx.fillRect(
          x + (col + quiet) * cell,
          y + (row + quiet) * cell,
          Math.ceil(cell),
          Math.ceil(cell)
        );
      }
    }
  }
}

export async function renderStaffIdCardFrontCanvas(
  staff: StaffIdCardData,
  logoSrc = "/tanjuriel-logo.jpg"
): Promise<HTMLCanvasElement> {
  const canvas = document.createElement("canvas");
  canvas.width = ID_CARD_WIDTH;
  canvas.height = ID_CARD_HEIGHT;
  const ctx = canvas.getContext("2d")!;

  const [logoImg, photoImg] = await Promise.all([
    loadImage(logoSrc),
    staff.photoUrl ? loadImage(staff.photoUrl) : Promise.resolve(null)
  ]);

  // White card base
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, ID_CARD_WIDTH, ID_CARD_HEIGHT);

  // Top-left sky-blue outer diagonal accent
  ctx.fillStyle = "#5da8f6";
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(132, 0);
  ctx.lineTo(46, 86);
  ctx.lineTo(0, 132);
  ctx.closePath();
  ctx.fill();

  // Top-left deep royal-blue vertical/angled ribbon
  ctx.fillStyle = "#1860b5";
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(46, 0);
  ctx.lineTo(46, 456);
  ctx.lineTo(0, 502);
  ctx.closePath();
  ctx.fill();

  // Subtle upper-right sweeping sky-blue curve
  ctx.strokeStyle = "#bfdbfe";
  ctx.lineWidth = 10;
  ctx.lineCap = "round";
  ctx.beginPath();
  ctx.moveTo(476, 196);
  ctx.quadraticCurveTo(544, 272, 650, 248);
  ctx.stroke();

  // Subtle lower-left sweeping sky-blue curve
  ctx.beginPath();
  ctx.moveTo(-12, 808);
  ctx.quadraticCurveTo(64, 836, 94, 914);
  ctx.stroke();

  // Bottom-right sky-blue diagonal triangle
  ctx.fillStyle = "#5da8f6";
  ctx.beginPath();
  ctx.moveTo(540, 954);
  ctx.lineTo(638, 856);
  ctx.lineTo(638, 954);
  ctx.closePath();
  ctx.fill();

  // Bottom royal-blue corporate footer band
  ctx.fillStyle = "#1860b5";
  ctx.fillRect(0, 954, ID_CARD_WIDTH, 57);

  // Darker royal-blue right bevel inside footer
  ctx.fillStyle = "#0f4c9c";
  ctx.beginPath();
  ctx.moveTo(504, 1011);
  ctx.lineTo(560, 954);
  ctx.lineTo(638, 954);
  ctx.lineTo(638, 1011);
  ctx.closePath();
  ctx.fill();

  // Centered Stacked Header (Larger Logo + Bold Centered TANJURIEL CORPORATION)
  const logoSize = 96;
  if (logoImg) {
    ctx.drawImage(logoImg, (ID_CARD_WIDTH - logoSize) / 2, 16, logoSize, logoSize);
  }
  ctx.textAlign = "center";
  ctx.textBaseline = "top";
  ctx.fillStyle = "#0b192c";
  ctx.font = '800 31px "Inter", "Segoe UI", Arial, sans-serif';
  ctx.fillText("TANJURIEL CORPORATION", ID_CARD_WIDTH / 2, 116);

  // Larger Centered Portrait Photo Frame
  const photoW = 248;
  const photoH = 276;
  const photoX = (ID_CARD_WIDTH - photoW) / 2;
  const photoY = 162;

  ctx.save();
  ctx.shadowColor = "rgba(15, 23, 42, 0.14)";
  ctx.shadowBlur = 22;
  ctx.shadowOffsetY = 8;
  ctx.fillStyle = "#ffffff";
  roundedRectPath(ctx, photoX - 7, photoY - 7, photoW + 14, photoH + 14, 12);
  ctx.fill();
  ctx.restore();

  ctx.strokeStyle = "#e2e8f0";
  ctx.lineWidth = 2;
  roundedRectPath(ctx, photoX - 7, photoY - 7, photoW + 14, photoH + 14, 12);
  ctx.stroke();

  ctx.save();
  roundedRectPath(ctx, photoX, photoY, photoW, photoH, 6);
  ctx.clip();
  if (photoImg) {
    drawCoverImage(ctx, photoImg, photoX, photoY, photoW, photoH);
  } else {
    const grad = ctx.createLinearGradient(photoX, photoY, photoX, photoY + photoH);
    grad.addColorStop(0, "#f1f5f9");
    grad.addColorStop(1, "#e2e8f0");
    ctx.fillStyle = grad;
    ctx.fillRect(photoX, photoY, photoW, photoH);

    ctx.fillStyle = "#ffffff";
    ctx.beginPath();
    ctx.arc(ID_CARD_WIDTH / 2, photoY + 116, 52, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#1860b5";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.font = '800 38px "Inter", "Segoe UI", Arial, sans-serif';
    const initials =
      staff.fullName
        .trim()
        .split(/\s+/)
        .slice(0, 2)
        .map((p) => p[0]?.toUpperCase() ?? "")
        .join("") || "TC";
    ctx.fillText(initials, ID_CARD_WIDTH / 2, photoY + 118);

    ctx.fillStyle = "#64748b";
    ctx.font = '600 17px "Inter", "Segoe UI", Arial, sans-serif';
    ctx.fillText("STAFF PHOTO", ID_CARD_WIDTH / 2, photoY + 206);
  }
  ctx.restore();

  // Larger Staff Name
  ctx.textAlign = "center";
  ctx.textBaseline = "top";
  ctx.fillStyle = "#0b192c";
  let nameFontSize = 42;
  ctx.font = `800 ${nameFontSize}px "Inter", "Segoe UI", Arial, sans-serif`;
  while (nameFontSize > 28 && ctx.measureText(staff.fullName).width > ID_CARD_WIDTH - 80) {
    nameFontSize -= 2;
    ctx.font = `800 ${nameFontSize}px "Inter", "Segoe UI", Arial, sans-serif`;
  }
  ctx.fillText(fitText(ctx, staff.fullName, ID_CARD_WIDTH - 68), ID_CARD_WIDTH / 2, 456);

  // Larger Royal Blue Job Title Pill
  const titleText = staff.jobTitle || "Staff Member";
  ctx.font = '700 25px "Inter", "Segoe UI", Arial, sans-serif';
  const measuredTitle = Math.min(ctx.measureText(titleText).width, ID_CARD_WIDTH - 140);
  const pillW = Math.max(264, measuredTitle + 66);
  const pillH = 50;
  const pillX = (ID_CARD_WIDTH - pillW) / 2;
  const pillY = 512;

  ctx.fillStyle = "#1860b5";
  roundedRectPath(ctx, pillX, pillY, pillW, pillH, 7);
  ctx.fill();

  ctx.fillStyle = "#ffffff";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(fitText(ctx, titleText, pillW - 36), ID_CARD_WIDTH / 2, pillY + pillH / 2 + 1);

  // Larger Structured Details Block (ID No, Subsidiary, Unit / Dept — NO staff phone)
  const rows: Array<[string, string, boolean?]> = [
    ["ID No", staff.staffNumber || "—", true],
    ["Subsidiary", staff.subsidiaryName || "Tanjuriel Corporation"],
    ["Unit / Dept", staff.departmentName || "—"]
  ];

  const labelX = 64;
  const colonX = 214;
  const valueX = 234;
  const maxValW = ID_CARD_WIDTH - valueX - 30;
  let rowY = 584;

  ctx.textAlign = "left";
  ctx.textBaseline = "top";
  for (const [label, value, isMono] of rows) {
    ctx.fillStyle = "#0b192c";
    ctx.font = '700 24.5px "Inter", "Segoe UI", Arial, sans-serif';
    ctx.fillText(label, labelX, rowY);
    ctx.fillText(":", colonX, rowY);

    ctx.fillStyle = "#0f172a";
    ctx.font = isMono
      ? '700 23px "JetBrains Mono", "Consolas", monospace'
      : '600 24.5px "Inter", "Segoe UI", Arial, sans-serif';
    ctx.fillText(fitText(ctx, value, maxValW), valueX, rowY + (isMono ? 1 : 0));
    rowY += 44;
  }

  // Larger Crisp Scannable QR Code at Bottom
  const qrSize = 176;
  const qrX = (ID_CARD_WIDTH - qrSize) / 2;
  const qrY = 732;
  drawQrCode(ctx, buildVerifyUrl(staff), qrX, qrY, qrSize);

  ctx.fillStyle = "#475569";
  ctx.textAlign = "center";
  ctx.textBaseline = "top";
  ctx.font = '700 17px "Inter", "Segoe UI", Arial, sans-serif';
  ctx.fillText("SCAN TO VERIFY STAFF", ID_CARD_WIDTH / 2, qrY + qrSize + 14);

  // Larger Footer Band Tagline
  ctx.fillStyle = "#ffffff";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.font = '800 20px "Inter", "Segoe UI", Arial, sans-serif';
  ctx.fillText("LIBERATING THE NATIONS", ID_CARD_WIDTH / 2, 983);

  return canvas;
}

export async function renderStaffIdCardBackCanvas(
  staff: StaffIdCardData,
  logoSrc = "/tanjuriel-logo.jpg",
  signatureSrc = "/doa-signature.png"
): Promise<HTMLCanvasElement> {
  const canvas = document.createElement("canvas");
  canvas.width = ID_CARD_WIDTH;
  canvas.height = ID_CARD_HEIGHT;
  const ctx = canvas.getContext("2d")!;

  const [logoImg, sigImg] = await Promise.all([loadImage(logoSrc), loadImage(signatureSrc)]);

  // White base
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, ID_CARD_WIDTH, ID_CARD_HEIGHT);

  // Top royal-blue band + sky accent
  ctx.fillStyle = "#1860b5";
  ctx.fillRect(0, 0, ID_CARD_WIDTH, 76);
  ctx.fillStyle = "#5da8f6";
  ctx.beginPath();
  ctx.moveTo(0, 76);
  ctx.lineTo(148, 76);
  ctx.lineTo(92, 106);
  ctx.lineTo(0, 106);
  ctx.closePath();
  ctx.fill();

  // Bottom sky triangle + royal-blue footer band
  ctx.fillStyle = "#5da8f6";
  ctx.beginPath();
  ctx.moveTo(0, 954);
  ctx.lineTo(96, 954);
  ctx.lineTo(0, 858);
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = "#1860b5";
  ctx.fillRect(0, 954, ID_CARD_WIDTH, 57);

  // Larger Top Band Heading
  ctx.fillStyle = "#ffffff";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.font = '800 24px "Inter", "Segoe UI", Arial, sans-serif';
  ctx.fillText("OFFICIAL STAFF IDENTITY CARD", ID_CARD_WIDTH / 2, 38);

  // Larger Centered Logo & Company Name
  if (logoImg) {
    ctx.drawImage(logoImg, (ID_CARD_WIDTH - 114) / 2, 98, 114, 114);
  }
  ctx.textBaseline = "top";
  ctx.fillStyle = "#0b192c";
  ctx.font = '800 30px "Inter", "Segoe UI", Arial, sans-serif';
  ctx.fillText("TANJURIEL CORPORATION", ID_CARD_WIDTH / 2, 218);
  ctx.fillStyle = "#1860b5";
  ctx.font = '700 18.5px "Inter", "Segoe UI", Arial, sans-serif';
  ctx.fillText("OFFICE OF ADMINISTRATION & HUMAN RESOURCES", ID_CARD_WIDTH / 2, 256);

  // Larger Terms Box with Official HQ Address & Phone Number (auto-sized height)
  const boxX = 38;
  const boxY = 296;
  const boxW = ID_CARD_WIDTH - 76;

  const clauses = [
    "1. This identity card remains the property of Tanjuriel Corporation and is strictly non-transferable.",
    "2. The bearer is an authorised member of staff and must display this card while on official premises or duty.",
    "3. If found, please return immediately to Tanjuriel Corporation HQ, No. 1A Kashim Ibrahim Street or call 09031110001."
  ];

  ctx.font = '600 22px "Inter", "Segoe UI", Arial, sans-serif';
  const lineH = 30;
  const clauseGap = 15;
  const wrappedClauses = clauses.map((c) => wrapLines(ctx, c, boxW - 44));
  const totalLines = wrappedClauses.reduce((acc, lines) => acc + lines.length, 0);
  const contentH = totalLines * lineH + (clauses.length - 1) * clauseGap;
  const boxH = contentH + 44;

  ctx.fillStyle = "#f8fafc";
  ctx.strokeStyle = "#cbd5e1";
  ctx.lineWidth = 2;
  roundedRectPath(ctx, boxX, boxY, boxW, boxH, 18);
  ctx.fill();
  ctx.stroke();

  ctx.textAlign = "left";
  ctx.fillStyle = "#1e293b";
  let cy = boxY + 22;
  for (const lines of wrappedClauses) {
    for (const line of lines) {
      ctx.fillText(line, boxX + 22, cy);
      cy += lineH;
    }
    cy += clauseGap;
  }

  // Validity Only Pill (Staff ID removed from back — shown on front alone)
  const valY = boxY + boxH + 18;
  const valH = 60;
  ctx.fillStyle = "#eff6ff";
  ctx.strokeStyle = "#93c5fd";
  ctx.lineWidth = 2;
  roundedRectPath(ctx, boxX, valY, boxW, valH, 16);
  ctx.fill();
  ctx.stroke();

  ctx.textBaseline = "middle";
  ctx.textAlign = "left";
  ctx.fillStyle = "#475569";
  ctx.font = '700 22px "Inter", "Segoe UI", Arial, sans-serif';
  ctx.fillText("Valid Until", boxX + 24, valY + valH / 2);

  ctx.textAlign = "right";
  ctx.fillStyle = "#1860b5";
  ctx.font = '800 23px "Inter", "Segoe UI", Arial, sans-serif';
  ctx.fillText(staff.validUntil || "December 2027", boxX + boxW - 24, valY + valH / 2);

  // Larger Director of Administration Transparent Signature above Signatory Line
  const lineY = 868;
  if (sigImg) {
    const sigH = 122;
    const sigW = (sigImg.width / sigImg.height) * sigH;
    const sigTop = Math.max(valY + valH + 6, lineY - 104);
    ctx.drawImage(sigImg, (ID_CARD_WIDTH - sigW) / 2, sigTop, sigW, sigH);
  }

  ctx.strokeStyle = "#64748b";
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.moveTo(ID_CARD_WIDTH / 2 - 165, lineY);
  ctx.lineTo(ID_CARD_WIDTH / 2 + 165, lineY);
  ctx.stroke();

  ctx.textBaseline = "top";
  ctx.textAlign = "center";
  ctx.fillStyle = "#0b192c";
  ctx.font = '800 24px "Inter", "Segoe UI", Arial, sans-serif';
  ctx.fillText("Director of Administration", ID_CARD_WIDTH / 2, lineY + 12);
  ctx.fillStyle = "#475569";
  ctx.font = '600 18.5px "Inter", "Segoe UI", Arial, sans-serif';
  ctx.fillText("Authorised Signatory · Tanjuriel Corporation", ID_CARD_WIDTH / 2, lineY + 44);

  // Larger Bottom Footer Band (matches Front identically)
  ctx.fillStyle = "#ffffff";
  ctx.textBaseline = "middle";
  ctx.font = '800 20px "Inter", "Segoe UI", Arial, sans-serif';
  ctx.fillText("LIBERATING THE NATIONS", ID_CARD_WIDTH / 2, 983);

  return canvas;
}
