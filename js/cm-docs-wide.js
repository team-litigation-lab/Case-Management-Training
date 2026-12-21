/* 📁 CASE DOCUMENTS, FULL WIDTH AND EASY TO READ
   The owner, on the Case Documents page (view "casedocs", js/cm-case-flow.js caseFlowDocuments): "Full width, Bigger bolder
   fonts". The page takes the whole width of the screen, like the 🧪 Practice Lab, and every piece of its text is bold and at
   least 16px: each document's title, its Case Flow day, its description, the CMS category, the trainer's 🔑 audit notes and
   the buttons. Styles only, scoped to the page (its Case Profile | 📁 Documents switch row is on it alone); they override the
   page's inline sizes, so they carry !important. */
(function(){
"use strict";
if(typeof document === "undefined") return;
const P = "main:has(.cf-docs-switch-row)";
const st = document.createElement("style"); st.id = "cm-docs-wide"; st.textContent = `
${P}{max-width:none !important;width:100% !important;padding-left:24px !important;padding-right:24px !important;box-sizing:border-box;}
${P} .page-hero,${P} .cm-lib-folder,${P} > .card{max-width:none !important;}
${P} .page-hero p,${P} .page-hero p[style]{font-size:18px !important;font-weight:700 !important;max-width:none !important;line-height:1.5 !important;}
${P} .cm-lib-folder{padding:18px 24px !important;}
${P} .cm-lib-folder h3{font-size:21px !important;font-weight:800 !important;margin:0 0 6px !important;}
${P} .cm-lib-folder h3 span{font-size:17px !important;font-weight:700 !important;}
${P} .cm-doc-row{padding:12px 0 !important;font-size:17px !important;gap:16px !important;}
${P} .cm-doc-row .t{font-size:19px !important;font-weight:800 !important;}
${P} .cm-doc-row .t + span,${P} .cm-doc-row span[style]{font-size:16px !important;font-weight:700 !important;}
${P} .cm-doc-row .d{font-size:17px !important;font-weight:700 !important;color:var(--ink) !important;line-height:1.45 !important;margin-top:3px;}
${P} .cm-doc-row .cm-key{font-size:16px !important;font-weight:700 !important;line-height:1.45 !important;}
${P} .cm-doc-row .cms{font-size:16px !important;font-weight:700 !important;padding:4px 12px !important;}
${P} .cm-doc-row .btn{font-size:16px !important;font-weight:800 !important;padding:8px 16px !important;}
${P} .cm-doc-row > div:last-child{gap:10px !important;}
${P} .cf-note,${P} .card[style*="border-left"]{font-size:16px !important;font-weight:700 !important;}
${P} .cf-docs-switch button{font-size:17px !important;font-weight:800 !important;}
@media (max-width:900px){${P}{padding-left:16px !important;padding-right:16px !important;}${P} .cm-doc-row{flex-wrap:wrap;}${P} .cm-doc-row > div:first-child{flex:1 1 100%;}${P} .cm-doc-row > div:last-child{flex-wrap:wrap;}}
`;
document.head.appendChild(st);
})();
