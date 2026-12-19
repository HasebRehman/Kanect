import {test} from "node:test";
import assert from "node:assert/strict";
import {mailDocument,emailFrameDocument} from "../src/connectors/google/mail-document.ts";
const body=(html:string)=>({id:"message1",payload:{mimeType:"text/html",body:{data:Buffer.from(html).toString("base64url")}}});
test("email HTML preserves styled links and images but removes active content",()=>{
 const result=mailDocument(body('<a href="https://example.com/account" style="background-color:#426b46;color:white;padding:12px;border-radius:8px">Open account</a><img src="https://example.com/logo.png"><script>alert(1)</script><iframe src="https://evil.example"></iframe><form action="https://evil.example"><input></form><a href="javascript:alert(1)" onclick="alert(1)">Bad</a><div style="background-image:url(https://evil.example)">Hello</div>'));
 assert.match(result.html!,/background-color:#426b46/);assert.match(result.html!,/href="https:\/\/example.com\/account"/);
 assert.match(result.html!,/target="_blank"/);assert.match(result.html!,/noopener noreferrer/);
 assert.match(result.html!,/src="https:\/\/example.com\/logo.png"/);
 assert.doesNotMatch(result.html!,/javascript:|onclick|<script|<iframe|<form|<input|background-image/);
 const frame=emailFrameDocument(result.html!,"http://localhost:3000");
 assert.match(frame,/default-src 'none'/);assert.match(frame,/form-action 'none'/);
});
test("inline CID images point only at this message's own authenticated attachment route",()=>{
 const result=mailDocument({id:"message1",payload:{parts:[{mimeType:"text/html",body:{data:Buffer.from('<img src="cid:logo"><img src="cid:missing">').toString("base64url")}},{partId:"1",mimeType:"image/png",filename:"logo.png",headers:[{name:"Content-ID",value:"<logo>"}],body:{attachmentId:"private-file-id",size:50}}]}});
 assert.match(result.html!,/\/api\/gmail\/attachment\?message_id=message1&amp;part_id=1&amp;inline=1/);
 assert.doesNotMatch(result.html!,/private-file-id|cid:/);
 assert.equal(result.attachments[0].name,"logo.png");assert.equal(result.attachments[0].size,50);
});
test("hidden preheaders stay hidden and zero line-height wrappers cannot overlap visible text",()=>{
 const result=mailDocument(body('<div style="display:none!important;line-height:0;max-height:0">Hidden preview</div><div style="visibility:hidden;opacity:0">Hidden text</div><div hidden>Hidden attribute</div><div style="font-size:0px;line-height:0px"><h1>Account update</h1><p>Readable paragraph</p></div>'));
 assert.doesNotMatch(result.html!,/Hidden preview|Hidden text|Hidden attribute/);
 assert.doesNotMatch(result.html!,/(?:font-size|line-height):0/);
 assert.match(result.html!,/Account update/);assert.match(result.html!,/Readable paragraph/);
});
test("template title and preview metadata are excluded without removing real body headings",()=>{
 const result=mailDocument(body('<html><head><title>Subject and preview metadata</title></head><body><div class="email-preheader"><h1>Extra preview copy</h1></div><span id="preview-text">Another hidden preview</span><h1>Actual newsletter heading</h1><p>Actual email body</p></body></html>'));
 assert.doesNotMatch(result.html!,/Subject and preview metadata|Extra preview copy|Another hidden preview/);
 assert.match(result.html!,/Actual newsletter heading/);assert.match(result.html!,/Actual email body/);
});
test("Indeed's clipped zero-size heading stays removed rather than becoming a visible heading",()=>{
 const result=mailDocument(body('<table><tr><td><h1 style="font-size:0;line-height:0;margin:0;padding:0;overflow:hidden;height:0;width:0;text-indent:-9999px">Hidden duplicated job preview</h1><h2>Actual job alert</h2><p>View your matching jobs.</p></td></tr></table>'));
 assert.doesNotMatch(result.html!,/Hidden duplicated job preview|<h1/);
 assert.match(result.html!,/Actual job alert/);assert.match(result.html!,/View your matching jobs/);
});
test("email stylesheet rules preserve CTA padding and information box layout",()=>{
 const result=mailDocument(body('<html><head><style>.cta{display:inline-block;background:#0b57d0;color:#fff;padding:12px 24px;border-radius:24px;margin-top:16px;text-decoration:none}.info{padding:16px 20px;background-color:#d3e3fd;border:1px solid #aabbcc;border-radius:12px;margin-bottom:24px}.info td{vertical-align:top;padding-right:12px}</style></head><body style="font-family:Arial;font-size:14px"><div class="info"><table><tr><td>Icon</td><td>Account information</td></tr></table></div><a class="cta" href="https://example.com/account">Go to your account</a></body></html>'));
 assert.match(result.html!,/padding:12px 24px/);assert.match(result.html!,/margin-top:16px/);
 assert.match(result.html!,/padding:16px 20px/);assert.match(result.html!,/border:1px solid #aabbcc/);
 assert.match(result.html!,/padding-right:12px/);assert.match(result.html!,/vertical-align:top/);
 assert.doesNotMatch(result.html!,/<style|<head/);
});
