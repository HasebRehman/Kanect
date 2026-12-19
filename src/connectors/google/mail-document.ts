import sanitizeHtml from "sanitize-html";
import juice from "juice";
import type { gmail_v1 } from "googleapis/build/src/apis/gmail/v1.js";

const lengthValue = /^(?:0|auto|[\d.]+(?:px|pt|em|rem|%))$/;
const spacingValue = /^(?:0|auto|[\d.]+(?:px|pt|em|rem|%))(?:\s+(?:0|auto|[\d.]+(?:px|pt|em|rem|%))){0,3}$/;
const colorValue = /^(?:#[\da-f]{3,8}|[a-z]+|rgba?\([\d\s.,%]+\))$/i;
const borderValue = /^(?:0|none|[\d.]+(?:px|pt)\s+(?:solid|dashed|dotted)\s+(?:#[\da-f]{3,8}|[a-z]+|rgba?\([\d\s.,%]+\)))$/i;
const layoutStyles = Object.fromEntries([
  ...["margin","padding"].flatMap(property=>[[property,[spacingValue]],...["top","right","bottom","left"].map(side=>[`${property}-${side}`,[lengthValue]])]),
  ...["border","border-top","border-right","border-bottom","border-left"].map(property=>[property,[borderValue]]),
  ...["border","border-top","border-right","border-bottom","border-left"].flatMap(property=>[
    [`${property}-width`,[lengthValue]],[`${property}-style`,[/^(none|solid|dashed|dotted)$/]],[`${property}-color`,[colorValue]],
  ]),
  ...["width","min-width","max-width","height","min-height","max-height"].map(property=>[property,[lengthValue]]),
]);

export function messageParts(part?: gmail_v1.Schema$MessagePart): gmail_v1.Schema$MessagePart[] {
  return part ? [part, ...(part.parts ?? []).flatMap(child => messageParts(child))] : [];
}
export function attachmentUrl(messageId: string, partId: string, inline = false) {
  return `/api/gmail/attachment?message_id=${encodeURIComponent(messageId)}&part_id=${encodeURIComponent(partId)}${inline ? "&inline=1" : ""}`;
}
export function mailDocument(message: gmail_v1.Schema$Message) {
  const parts = messageParts(message.payload);
  const attachments = parts.filter(p => p.filename || p.body?.attachmentId).map(p => ({
    part_id: p.partId ?? "", name: p.filename || "Inline image", mime_type: p.mimeType || "application/octet-stream",
    size: p.body?.size ?? 0, url: attachmentUrl(message.id!, p.partId ?? ""),
  }));
  const html = parts.filter(p => !p.filename && p.mimeType === "text/html" && p.body?.data)
    .map(p => Buffer.from(p.body!.data!, "base64url").toString("utf8")).join("\n");
  let styled = html.slice(0, 1_000_000);
  if(styled) {
    try { styled = juice(styled,{applyStyleTags:true,removeStyleTags:true,applyWidthAttributes:false,applyHeightAttributes:false,preserveMediaQueries:false,preserveFontFaces:false,preserveKeyFrames:false,preservePseudos:false}); }
    catch { /* Malformed sender CSS still goes through the sanitizer below. */ }
  }
  const clean = html ? sanitizeHtml(styled, {
    nonTextTags: ["head", "title", "script", "style", "textarea", "option"],
    allowedTags: [...sanitizeHtml.defaults.allowedTags, "img", "font", "center"],
    allowedAttributes: {"*": ["style", "dir", "align", "width", "height", "bgcolor"], a: ["href", "target", "rel", "title", "style"], img: ["src", "alt", "width", "height", "style"], td: ["colspan", "rowspan", "style", "width", "height", "align", "valign", "bgcolor"], table: ["width", "cellpadding", "cellspacing", "border", "style", "align", "bgcolor"], font: ["color", "size", "face"]},
    allowedSchemes: ["https", "http", "mailto", "tel"], allowProtocolRelative: false,
    exclusiveFilter: frame => /(?:^|;)\s*display\s*:\s*none\s*(?:!important)?\s*(?:;|$)/i.test(frame.attribs.style ?? ""),
    allowedStyles: {"*": {
      ...layoutStyles,
      "color": [colorValue], "background": [colorValue],
      "background-color": [colorValue],
      "font-family": [/^[\w\s,'"-]+$/], "font-size": [/^[\d.]+(px|pt|em|rem|%)$/],
      "font": [/^[\w\s.,'"/%-]+$/],
      "font-weight": [/^(normal|bold|[1-9]00)$/], "text-align": [/^(left|right|center|justify)$/],
      "text-decoration": [/^(none|underline|line-through)$/], "line-height": [/^(normal|[\d.]+(px|pt|em|%)?)$/],
      "border-radius": [spacingValue], "display": [/^(block|inline|inline-block|table|table-row|table-cell|none)$/],
      "border-collapse": [/^(collapse|separate)$/], "border-spacing": [spacingValue],
      "vertical-align": [/^(top|middle|bottom|baseline)$/], "box-sizing": [/^(border-box|content-box)$/],
      "font-style": [/^(normal|italic|oblique)$/], "letter-spacing": [/^(normal|[\d.]+(?:px|em))$/],
      "overflow": [/^(hidden|auto|visible)$/],
    }},
    transformTags: {
      body: (tagName,attrs)=>({tagName:"div",attribs:attrs}),
      "*": (tagName, attrs) => {
        const style = attrs.style ?? "";
        const preheader = /(?:^|[\s_-])(?:preheader|pre-header|preview-text|previewtext|email-preview|emailpreview)(?:$|[\s_-])/i.test(`${attrs.class ?? ""} ${attrs.id ?? ""}`);
        const clipped = /(?:^|;)\s*(?:height|max-height)\s*:\s*0(?:\.0+)?(?:px|pt|em|%)?\s*(?:!important)?\s*(?:;|$)/i.test(style)
          && /(?:^|;)\s*overflow\s*:\s*hidden\b/i.test(style);
        const hidden = preheader || clipped || "hidden" in attrs || /(?:^|;)\s*(?:display\s*:\s*none|visibility\s*:\s*hidden|mso-hide\s*:\s*all|opacity\s*:\s*0(?:\.0+)?\s*(?:;|$)|max-height\s*:\s*0(?:px|pt|em|%)?\s*(?:;|$))/i.test(style);
        if(hidden) return {tagName,attribs:{...attrs,style:"display:none"}};
        // Email templates often rely on CSS classes to reset a zero-height
        // wrapper. Those styles are removed, so reset zero text metrics too.
        return {tagName,attribs:{...attrs,style:style.replace(/(?:^|;)\s*(?:line-height|font-size)\s*:\s*0(?:\.0+)?(?:px|pt|em|rem|%)?\s*(?:!important)?(?=;|$)/gi,";")}};
      },
      a: (_tag, attrs) => ({tagName:"a", attribs:{...attrs,target:"_blank",rel:"noopener noreferrer"}}),
      img: (_tag, attrs) => {
        let src = attrs.src ?? "";
        if (src.toLowerCase().startsWith("cid:")) {
          const cid = src.slice(4);
          const part = parts.find(p => p.headers?.some(h => h.name?.toLowerCase() === "content-id" && h.value?.replace(/^<|>$/g, "") === cid));
          src = part ? attachmentUrl(message.id!, part.partId ?? "", true) : "";
        } else if (!/^https:\/\//i.test(src)) src = "";
        return {tagName:"img",attribs:{...attrs,src}};
      },
    },
  }) : null;
  return { html: clean, attachments };
}

export function emailFrameDocument(html: string, origin: string) {
  // No scripts, forms, nested frames, or connections. Links open outside the isolated document.
  const policy = `default-src 'none'; img-src https: blob: ${origin}; style-src 'unsafe-inline'; font-src 'none'; form-action 'none'; base-uri 'none'`;
  return `<!doctype html><html><head><meta http-equiv="Content-Security-Policy" content="${policy}"><meta name="referrer" content="no-referrer"><style>html{scrollbar-width:thin;scrollbar-color:#78976a #f4f7f0}::-webkit-scrollbar{width:5px;height:5px}::-webkit-scrollbar-track{background:#f4f7f0}::-webkit-scrollbar-thumb{background:#78976a;border-radius:10px}::-webkit-scrollbar-thumb:hover{background:#426b46}::-webkit-scrollbar-button{display:none}body{margin:0;padding:12px 8px;font:15px/1.65 Arial,sans-serif;color:#293c30;overflow-wrap:anywhere}img{max-width:100%;height:auto}table{max-width:100%}a{color:#28694f}pre{white-space:pre-wrap}</style></head><body>${html}</body></html>`;
}
