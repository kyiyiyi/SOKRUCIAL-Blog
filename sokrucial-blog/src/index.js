import defaults from "./pages.js";

const GAMES = [["sims-1", "The Sims"], ["sims-2", "The Sims 2"], ["sims-3", "The Sims 3"], ["sims-4", "The Sims 4"]];
const TOPICS = [["favorite-mods", "Favorite Mods"], ["save-file-diaries", "Save File Diaries"], ["sims", "Sims"], ["tutorials", "Tutorials"]];
const SITE = "https://sokrucial.com";
const DESCRIPTION = "SoKrucial Sims: save file diaries, world building, tutorials and downloads for The Sims games, by Kyla.";
const PAGES = { about: "About", faqs: "FAQs", privacy: "Privacy Policy" };
const PER_PAGE = 8;
const MAX_UPLOAD = 90 * 1024 * 1024;
const IMAGE_TYPES = { png: "image/png", jpg: "image/jpeg", jpeg: "image/jpeg", gif: "image/gif", webp: "image/webp" };

const esc = (s = "") => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
const slugify = (s) => s.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 60) || "post";
const safeUrl = (u) => (/^(https:\/\/|\/files\/)/.test(u) ? u : "");

/* Simple formatting: blank line = paragraph, ## heading, **bold**, *italic*, [text](https://link) */
function format(text) {
  const inline = (s) => esc(s)
    .replace(/!\[([^\]]*)\]\((\/files\/[^\s)]+)\)/g, '<img src="$2" alt="$1">')
    .replace(/\[([^\]]+)\]\((https:\/\/[^\s)]+)\)/g, '<a href="$2">$1</a>')
    .replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>")
    .replace(/\*([^*\n]+)\*/g, "<em>$1</em>");
  return String(text).replace(/\r/g, "").split(/\n\s*\n/).map((b) => b.trim()).filter(Boolean)
    .map((b) => {
      if (b.startsWith("## ")) return `<h2>${inline(b.slice(3))}</h2>`;
      if (b.startsWith("> ")) return `<blockquote>${inline(b.slice(2))}</blockquote>`;
      if (/^!\[[^\]]*\]\(\/files\//.test(b)) { const m=b.match(/^!\[([^\]]*)\]\((\/files\/[^)]+)\)$/); if(m) return `<figure><img src="${esc(m[2])}" alt="${esc(m[1])}"></figure>`; }
      const lines = b.split("\n");
      if (lines.every((line) => /^[-*] /.test(line))) return `<ul>${lines.map((line) => `<li>${inline(line.slice(2))}</li>`).join("")}</ul>`;
      if (lines.every((line) => /^\d+\. /.test(line))) return `<ol>${lines.map((line) => `<li>${inline(line.replace(/^\d+\. /, ""))}</li>`).join("")}</ol>`;
      return `<p>${inline(b).replace(/\n/g, "<br>")}</p>`;
    }).join("\n");
}

/* ---------- storage: one JSON file in R2 ---------- */
async function load(env) {
  const obj = await env.BUCKET.get("data.json");
  return obj ? { data: await obj.json(), etag: obj.etag } : { data: { posts: [], pages: {} }, etag: null };
}
async function save(env, change) {
  for (let i = 0; i < 3; i++) {
    const { data, etag } = await load(env);
    change(data);
    const onlyIf = etag ? { etagMatches: etag } : undefined;
    if (await env.BUCKET.put("data.json", JSON.stringify(data), { onlyIf })) return;
  }
  throw new Error("Could not save. Please try again.");
}
async function upload(env, file, imageOnly = false) {
  const name = file.name.replace(/[^A-Za-z0-9._-]+/g, "_").slice(-80);
  if (imageOnly && !IMAGE_TYPES[name.split(".").pop().toLowerCase()]) throw new Error("Pictures must be PNG, JPG, GIF or WEBP.");
  const key = `files/${crypto.randomUUID()}/${name}`;
  await env.BUCKET.put(key, file);
  return "/" + key;
}

/* ---------- page shell ---------- */
function respond(body, status = 200, extra = {}) {
  return new Response(body, { status, headers: {
    "content-type": "text/html; charset=utf-8",
    "content-security-policy": "default-src 'self'; img-src 'self' https:; style-src 'self' 'unsafe-inline'; script-src 'self' https://accounts.google.com; frame-src https://accounts.google.com; connect-src 'self' https://accounts.google.com https://oauth2.googleapis.com; frame-ancestors 'none'; form-action 'self'",
    "x-content-type-options": "nosniff", "referrer-policy": "same-origin", ...extra } });
}
function layout(title, path, main, posts = [], status = 200, seo = {}) {
  const fullTitle = path === "/" ? "S★KRUCIAL Sims" : `${title} | S★KRUCIAL Sims`;
  const description = esc(seo.description || DESCRIPTION);
  const canonical = esc(SITE + path);
  const image = esc(seo.image ? SITE + seo.image : SITE + "/logo.png");
  const hidden = status !== 200 || !!seo.noindex || path === "/admin" || path === "/search";
  const head = `<meta name="description" content="${description}">
${hidden ? '<meta name="robots" content="noindex">' : `<link rel="canonical" href="${canonical}">`}
<meta property="og:type" content="${seo.image !== undefined ? "article" : "website"}">
<meta property="og:title" content="${esc(fullTitle)}">
<meta property="og:description" content="${description}">
<meta property="og:url" content="${canonical}">
<meta property="og:image" content="${image}">`;
  const link = (href, label) => `<a href="${href}"${path === href ? ' aria-current="page"' : ""}>${label}</a>`;
  const games = GAMES.map(([g, name]) => `<li>${link(`/category/${g}`, name)}<ul class="sub-menu">${TOPICS.map(([t, l]) => `<li>${link(`/category/${g}/${t}`, l)}</li>`).join("")}</ul></li>`).join("");
  const recent = posts.slice(0, 4).map((p) => `<li><a href="/post/${p.slug}">${esc(p.title)}</a></li>`).join("");
  if (path === "/admin") return respond(`<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>SOKRUCIAL Studio</title><meta name="robots" content="noindex,nofollow"><link rel="stylesheet" href="/style.css"><script src="/admin.js" defer></script></head><body><div class="admin-wrap">${main}</div></body></html>`, status, { "cache-control": "private, no-store" });
  return respond(`<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(fullTitle)}</title>
${head}
<link rel="stylesheet" href="/style.css">${path.startsWith("/post/") ? '<script src="https://accounts.google.com/gsi/client" async defer></script><script src="/comments.js" defer></script>' : ""}</head><body><div class="wrap">
<header><a class="logo" href="/"><img src="/logo.png" alt="SoKrucial Sims"></a>
<nav class="nav" aria-label="Main"><ul><li>${link("/", "Home")}</li><li>${link("/about", "About")}</li><li>${link("/faqs", "FAQs")}</li>${games}</ul></nav></header>
<div class="layout"><main>${main}</main>
<aside class="box side"><img src="/avatar.png" alt="Illustrated portrait of Kyla with a green plumbob">
<h2>Sul Sul!</h2><p>Welcome to Sokrucial Sims!</p>
<p>My name is Kyla. I've been playing <em>The Sims</em> series since 2002 - and blogging about it since 2012.</p>
<p>On this blog, you will find save file diaries, world building, tutorials, and more for all Sims games.</p>
<form class="search-form" action="/search"><input class="search-field" name="q" aria-label="Search" placeholder="Search"> <button class="search-submit">Search</button></form>
${recent ? `<h3>Recent Posts</h3><ul>${recent}</ul>` : ""}</aside></div>
<footer>&copy; ${new Date().getFullYear()} SoKrucial Sims. A fan blog, not affiliated with or endorsed by Electronic Arts. <a href="/privacy">Privacy Policy</a></footer></div></body></html>`, status);
}
const sectionName = (s) => { const [g, t] = s.split("/"); return `${GAMES.find((x) => x[0] === g)?.[1] ?? ""}${t ? " · " + (TOPICS.find((x) => x[0] === t)?.[1] ?? "") : ""}`; };
const meta = (p) => `<p class="meta">${esc(p.date)} · <a href="/category/${p.section}">${sectionName(p.section)}</a></p>`;
const cover = (p) => (p.cover ? `<img class="cover" src="${esc(p.cover)}" alt="">` : "");
function listing(title, path, matches, all, page, extra = "") {
  const shown = matches.slice((page - 1) * PER_PAGE, page * PER_PAGE);
  const cards = shown.map((p) => `<article class="box"><h2><a href="/post/${p.slug}">${esc(p.title)}</a></h2>${meta(p)}${cover(p)}
<p>${esc(p.body.replace(/[#*]/g, "").slice(0, 180))}${p.body.length > 180 ? "…" : ""}</p><a class="button" href="/post/${p.slug}">Read more</a></article>`).join("");
  const nav = `<p class="pagination">${page > 1 ? `<a href="${path}?page=${page - 1}">← Newer</a>` : ""}${matches.length > page * PER_PAGE ? `<a href="${path}?page=${page + 1}">Older →</a>` : ""}</p>`;
  return layout(title, path, `<div class="box"><h1>${esc(title)}</h1>${extra}</div>${cards || '<div class="box"><p>Nothing here yet. Check back soon!</p></div>'}${nav}`, all);
}

/* ---------- sign in ---------- */
async function sign(env, text) {
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(env.ADMIN_PASSWORD), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  return [...new Uint8Array(await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(text)))].map((b) => b.toString(16).padStart(2, "0")).join("");
}
const same = (a, b) => a.length === b.length && [...a].reduce((d, c, i) => d | (c.charCodeAt(0) ^ b.charCodeAt(i)), 0) === 0;
async function signedIn(request, env) {
  const m = /(?:^|;\s*)session=(\d+)\.([0-9a-f]+)/.exec(request.headers.get("cookie") || "");
  return !!m && Number(m[1]) > Date.now() && same(m[2], await sign(env, m[1]));
}
const redirect = (to, cookie) => new Response(null, { status: 303, headers: { location: to, ...(cookie && { "set-cookie": cookie }) } });
const cookie = (v, age) => `session=${v}; Path=/; HttpOnly; Secure; SameSite=Strict; Max-Age=${age}`;
const adminPage = (main, status) => layout("Admin", "/admin", `<div class="admin-shell"><aside class="admin-sidebar"><a class="admin-brand" href="/admin">SOKRUCIAL <span>STUDIO</span></a><a class="active" href="/admin">Dashboard</a><a href="/admin">All posts</a><a href="/admin/edit">Create post</a><a href="/admin/media">Media library</a><a href="/admin/taxonomy">Categories &amp; tags</a><a href="/admin/comments">Comments</a><div class="sidebar-label">SITE CONTENT</div><a href="/admin/page?name=about">About page</a><a href="/admin/page?name=faqs">FAQs</a><a href="/admin/page?name=privacy">Privacy policy</a><form method="post" action="/admin/logout"><button class="admin-logout">Sign out ↗</button></form></aside><main class="admin-main">${main}</main></div>`, [], status);
function savePostData(data, values) {
  const id = values.id || crypto.randomUUID();
  let slug;
  let p = data.posts.find((x) => x.id === id);
  if (!p) {
    let candidate = slugify(values.title || "untitled");
    if (data.posts.some((x) => x.slug === candidate)) candidate += "-" + id.slice(0, 4);
    p = { id, slug: candidate, date: new Date().toLocaleDateString("en-US", { timeZone: "America/Chicago", dateStyle: "long" }), images: [] };
    data.posts.unshift(p);
  }
  Object.assign(p, { title: values.title, section: values.section, body: values.body,
    link: values.link === undefined ? (p.link || "") : safeUrl(values.link || ""),
    category: values.category === undefined ? (p.category || "") : values.category, tags: values.tags === undefined ? (p.tags || []) : values.tags, publishAt: values.publishAt === undefined ? (p.publishAt || "") : values.publishAt,
    scheduled: !!values.publishAt, draft: values.draft === undefined ? (p.draft ?? true) : !!values.draft });
  slug = p.slug;
  return { id, slug };
}

/* ---------- extended publishing, taxonomy, media and community ---------- */
const cleanText = (v, max=200) => String(v || "").replace(/[<>]/g, "").trim().slice(0,max);
function ensureData(d) {
  d.posts ||= [];
  d.pages ||= {};
  d.pageDrafts ||= {};
  d.categories ||= [];
  d.tags ||= [];
  d.comments ||= [];
  d.media ||= [];
  d.editDrafts ||= {};
}
function publicComments(d, postId) { return (d.comments || []).filter(c => c.postId === postId && c.status === "approved"); }
function commentMarkup(comments, clientId="") { return `<section class="box comments"><h2>Community notes</h2>${comments.map(c=>`<article class="comment"><strong>${esc(c.displayName)}</strong><small>${esc(c.date)}</small><p>${esc(c.body)}</p></article>`).join("") || "<p>No public comments yet. Be the first to leave a note.</p>"}<h3>Leave a comment</h3><form method="post" action="/comment"><input type="hidden" name="postId" value="__POST_ID__"><label>How should we display you?</label><div class="field-row"><label><input type="radio" name="identity" value="anonymous" checked> KRU Member (anonymous)</label><label><input type="radio" name="identity" value="google"> Google sign-in</label></div><label>Public nickname (required with Google; ignored for anonymous)</label><input name="nickname" maxlength="32" placeholder="Choose a nickname"><label>Comment</label><textarea name="body" rows="4" maxlength="2000" required></textarea><input type="hidden" name="credential"><div class="google-signin" data-client-id="${esc(clientId)}"><div id="google-signin-button"></div><small>Google sign-in is optional. You can remain anonymous.</small></div><input name="website" tabindex="-1" autocomplete="off" class="honeypot"><button class="button">Submit for moderation</button><p class="muted">Comments are reviewed before appearing. Your email is never displayed.</p></form></section>`; }
function taxonomyPage(data) { const cats=(data.categories||[]).map(c=>`<li>${esc(c.name)} <small>/${esc(c.slug)}</small><form method="post" action="/admin/taxonomy"><input type="hidden" name="kind" value="category"><input type="hidden" name="action" value="delete"><input type="hidden" name="slug" value="${esc(c.slug)}"><button class="text-button">Remove</button></form></li>`).join(""); const tags=(data.tags||[]).map(t=>`<li>${esc(t.name)} <form method="post" action="/admin/taxonomy"><input type="hidden" name="kind" value="tag"><input type="hidden" name="action" value="delete"><input type="hidden" name="slug" value="${esc(t.slug)}"><button class="text-button">Remove</button></form></li>`).join(""); return `<section class="admin-panel"><h1>Categories &amp; tags</h1><div class="field-row"><div><h2>Categories</h2><form class="admin" method="post" action="/admin/taxonomy"><input type="hidden" name="kind" value="category"><input name="name" placeholder="Category name" required><button class="admin-button primary">Add category</button></form><ul>${cats||"<li>No custom categories yet.</li>"}</ul></div><div><h2>Tags</h2><form class="admin" method="post" action="/admin/taxonomy"><input type="hidden" name="kind" value="tag"><input name="name" placeholder="Tag name" required><button class="admin-button primary">Add tag</button></form><ul>${tags||"<li>No tags yet.</li>"}</ul></div></div></section>`; }
function commentsPage(data) { const rows=(data.comments||[]).slice().reverse().map(c=>`<article class="post-row"><div><strong>${esc(c.displayName)}</strong><small>${esc(c.date)} · ${esc(c.status)} · ${esc(data.posts.find(p=>p.id===c.postId)?.title||"Deleted post")}</small><p>${esc(c.body)}</p></div><div class="row-actions"><form method="post" action="/admin/comment"><input type="hidden" name="id" value="${esc(c.id)}"><button name="action" value="approve" class="admin-link">Approve</button><button name="action" value="hide" class="admin-link">Hide</button><button name="action" value="delete" class="text-button">Delete</button></form></div></article>`).join(""); return `<section class="admin-panel"><h1>Comment moderation</h1><p>Only approved comments are visible publicly.</p>${rows||"<p>No comments have been submitted.</p>"}</section>`; }
async function mediaPage(env) { const listed=await env.BUCKET.list({prefix:"files/",limit:1000}); const items=(listed.objects||[]).map(o=>{const url="/"+o.key, isImage=!!IMAGE_TYPES[o.key.split(".").pop().toLowerCase()]; return `<article class="media-card"${isImage?' data-image="true"':''}>${isImage?`<img src="${esc(url)}" alt="">`:`<div class="media-file-icon">FILE</div>`}<code>${esc(url)}</code><small>${Math.ceil(o.size/1024)} KB</small>${isImage?`<button type="button" class="copy-media" data-url="${esc(url)}">Copy URL</button>`:`<a class="admin-link" href="${esc(url)}" target="_blank" rel="noopener">Open file</a>`}<form method="post" action="/admin/media-delete" onsubmit="return confirm('Delete this uploaded file? Existing posts using it may show a broken link.');"><input type="hidden" name="key" value="${esc(o.key)}"><button class="text-button">Delete</button></form></article>`;}).join(""); return `<section class="admin-panel"><h1>Media library</h1><p>Reusable images and files stored in your Cloudflare R2 bucket. Drag an image into a post to insert it.</p><form method="post" enctype="multipart/form-data" action="/admin/media-upload"><input type="file" name="media" accept="image/png,image/jpeg,image/gif,image/webp" multiple required><button class="admin-button primary">Upload media</button></form><div class="media-grid">${items||"<p>No media uploaded yet.</p>"}</div></section>`; }
async function verifyGoogle(token, env) { if (!env.GOOGLE_CLIENT_ID) throw new Error("Google sign-in is not configured. Set GOOGLE_CLIENT_ID in Worker variables."); const r=await fetch("https://oauth2.googleapis.com/tokeninfo?id_token="+encodeURIComponent(token)); if(!r.ok) throw new Error("Google sign-in could not be verified."); const u=await r.json(); if(u.aud!==env.GOOGLE_CLIENT_ID || u.email_verified!=="true") throw new Error("Google account verification failed."); return u; }

/* ---------- admin ---------- */
function postForm(p = {}) {
  const options = GAMES.flatMap(([g]) => TOPICS.map(([t]) => `${g}/${t}`)).map((s) => `<option value="${s}"${p.section === s ? " selected" : ""}>${sectionName(s)}</option>`).join("");
  const keep = (field, label) => (p[field] ? `<label class="checkline"><input type="checkbox" name="remove_${field}"> Remove current ${label}</label>` : "");
  const raw = p.body || "";
  const scheduleValue = p.publishAt ? new Date(p.publishAt).toLocaleString("sv-SE", { timeZone: "America/Chicago", hour12: false }).replace(" ", "T").slice(0,16) : "";
  return `<section class="admin-panel editor-panel"><div class="admin-heading"><div><p class="eyebrow">SOKRUCIAL / STUDIO</p><h1>${p.id ? "Edit post" : "Create a post"}</h1><p class="muted">Write visually, switch to Markdown whenever you want.</p></div><a class="admin-link" href="/admin">← Dashboard</a></div>
<form class="admin editor-form" id="post-editor-form" method="post" action="/admin/post" enctype="multipart/form-data"><input type="hidden" name="id" value="${esc(p.id || "")}">
<label for="post-title">Post title</label><input id="post-title" name="title" required value="${esc(p.title)}" placeholder="Give this post a title…">
<div class="field-row"><div><label for="post-section">Category</label><select id="post-section" name="section">${options}</select></div><div><label>Visibility</label><label class="checkline"><input type="checkbox" name="draft"${p.draft ? " checked" : ""}> Keep as draft</label></div></div>
<label>Site category</label><input name="category" value="${esc(p.category||"")}" list="site-category-options" placeholder="Choose a category"><datalist id="site-category-options">${(p._categories||[]).map(c=>`<option value="${esc(c.name)}">`).join("")}</datalist><label>Tags (comma-separated)</label><input name="tags" list="site-tag-options" value="${esc((p.tags||[]).join(", "))}" placeholder="build, gameplay, mods"><datalist id="site-tag-options">${(p._tags||[]).map(t=>`<option value="${esc(t.name)}">`).join("")}</datalist><label>Schedule publication (optional)</label><input type="datetime-local" name="publishAt" value="${esc(scheduleValue)}"><div class="block-palette"><strong>ADD CONTENT BLOCK</strong><button type="button" data-insert="h2">Heading</button><button type="button" data-insert="blockquote">Quote</button><button type="button" data-insert="ul">Bullet list</button><button type="button" data-insert="figure">Image block</button><span>Drag images from Media Library into the editor.</span><a class="admin-link" href="/admin/media" target="_blank" rel="noopener">Open media library ↗</a></div><div class="editor-toolbar" role="toolbar" aria-label="Text formatting"><button type="button" data-command="bold"><b>B</b></button><button type="button" data-command="italic"><i>I</i></button><button type="button" data-command="formatBlock" data-value="h2">H2</button><button type="button" data-command="formatBlock" data-value="blockquote">Quote</button><button type="button" data-command="insertUnorderedList">• List</button><button type="button" data-command="createLink">Link</button><button type="button" id="editor-mode" aria-pressed="false">Markdown mode</button></div>
<div id="visual-editor" class="visual-editor" contenteditable="true" role="textbox" aria-multiline="true" aria-label="Post content">${format(raw)}</div><textarea id="markdown-editor" name="body" rows="18" aria-label="Markdown source" hidden>${esc(raw)}</textarea>
<p class="editor-help">Autosaves a private draft while you work. Use Preview to check the post before publishing.</p><p id="save-status" class="save-status" role="status">Changes not yet saved</p>
<div class="field-row media-fields"><div><label>Cover image</label><input type="file" name="cover" accept="image/png,image/jpeg,image/gif,image/webp">${keep("cover", "cover")}</div><div><label>Additional images</label><input type="file" name="images" multiple accept="image/png,image/jpeg,image/gif,image/webp">${keep("images", "extra pictures")}</div><div><label>Download file</label><input type="file" name="download">${keep("download", "download")}</div></div>
<label>External download link</label><input name="link" type="url" placeholder="https://" value="${esc(p.link)}">
<div class="editor-actions">
  <button
    class="admin-button secondary"
    type="button"
    id="preview-page"
  >
    Preview
  </button>

  <button
    class="admin-button primary"
    type="submit"
  >
    Save page
  </button>
</div></form></section>`;
}
async function admin(request, env, url) {
  if (!env.ADMIN_PASSWORD || env.ADMIN_PASSWORD.length < 12) return adminPage("<h1>Almost there</h1><p>Add a secret named ADMIN_PASSWORD (12 or more characters) in your Worker's settings.</p>", 503);
  const post = request.method === "POST";
  if (post && request.headers.get("origin") !== url.origin) return new Response("Forbidden", { status: 403 });
  if (url.pathname === "/admin/login" && post) {
    const tried = String((await request.formData()).get("password") || "");
    if (same(await sign(env, tried), await sign(env, env.ADMIN_PASSWORD))) {
      const exp = String(Date.now() + 7 * 864e5);
      return redirect("/admin", cookie(`${exp}.${await sign(env, exp)}`, 604800));
    }
    await new Promise((r) => setTimeout(r, 1500));
    return adminPage('<p>Wrong password.</p><a class="button" href="/admin">Try again</a>', 401);
  }
  if (!(await signedIn(request, env))) return adminPage('<h1>Sign in</h1><form class="admin" method="post" action="/admin/login"><label>Password</label><input type="password" name="password" required><button class="button">Sign in</button></form>');

  if (url.pathname === "/admin/media" && !post) return adminPage(await mediaPage(env));
  if (post && url.pathname === "/admin/media-upload") { const form=await request.formData(); const files=form.getAll("media").filter(f=>f?.size); for(const f of files) await upload(env,f,true); return redirect("/admin/media"); }
  if (post && url.pathname === "/admin/media-delete") { const form=await request.formData(); const key=String(form.get("key")||""); if(key.startsWith("files/") && !key.includes("..")) await env.BUCKET.delete(key); return redirect("/admin/media"); }
  if (url.pathname === "/admin/taxonomy") { const {data}=await load(env); ensureData(data); if(post){const f=await request.formData(), kind=String(f.get("kind")), action=String(f.get("action")||"add"), name=cleanText(f.get("name"),60), slug=slugify(name||String(f.get("slug")||"")); await save(env,d=>{ensureData(d); const key=kind==="tag"?"tags":"categories"; if(action==="delete") d[key]=d[key].filter(x=>x.slug!==String(f.get("slug"))); else if(name&&!d[key].some(x=>x.slug===slug)) d[key].push({name,slug});}); return redirect("/admin/taxonomy");} return adminPage(taxonomyPage(data)); }
  if (url.pathname === "/admin/comments" && !post) { const {data}=await load(env); ensureData(data); return adminPage(commentsPage(data)); }
  if (post && url.pathname === "/admin/comment") { const f=await request.formData(), id=String(f.get("id")), action=String(f.get("action")); await save(env,d=>{ensureData(d); if(action==="delete") d.comments=d.comments.filter(c=>c.id!==id); else {const c=d.comments.find(c=>c.id===id); if(c)c.status=action==="approve"?"approved":"hidden";}}); return redirect("/admin/comments"); }
  if (post && url.pathname === "/admin/autosave") {
    const values = await request.json();
    if (!String(values.title || "").trim()) return Response.json({ ok: false, error: "Add a title before autosaving." }, { status: 400 });
    let result;
    await save(env, (d) => { ensureData(d); const id=String(values.id||""); const existing=d.posts.find(p=>p.id===id); const draftValues={title:String(values.title).trim(),section:String(values.section||"sims-4/sims"),body:String(values.body||""),link:values.link===undefined?undefined:String(values.link),category:String(values.category||""),tags:Array.isArray(values.tags)?values.tags:[],publishAt:String(values.publishAt||"")}; if(existing && !existing.draft){d.editDrafts[id]={...draftValues,id}; result={id,slug:existing.slug};} else {result=savePostData(d,{...draftValues,id});} });
    return Response.json({ ok: true, ...result, savedAt: new Date().toISOString() });
  }
    // Save a private working copy of a static page.
  if (post && url.pathname === "/admin/page-autosave") {
    let values;

    try {
      values = await request.json();
    } catch {
      return Response.json(
        { ok: false, error: "The autosave request was not valid JSON." },
        { status: 400 }
      );
    }

    const name = String(values.name || "");

    if (!Object.hasOwn(PAGES, name)) {
      return Response.json(
        { ok: false, error: "Unknown page." },
        { status: 400 }
      );
    }

    const body = String(values.body || "");

    await save(env, (d) => {
      ensureData(d);
      d.pageDrafts[name] = {
        body,
        savedAt: new Date().toISOString()
      };
    });

    return Response.json({
      ok: true,
      name,
      savedAt: new Date().toISOString()
    });
  }
  if (post) {
    if (Number(request.headers.get("content-length")) > MAX_UPLOAD) return adminPage("<p>Those uploads are over 90 MB. Go back and use a download link for the large file.</p>", 413);
    const form = await request.formData();
    const text = (k) => String(form.get(k) || "").trim();
    const files = (k) => form.getAll(k).filter((f) => typeof f === "object" && f.size > 0);
    if (url.pathname === "/admin/logout") return redirect("/", cookie("", 0));
       if (url.pathname === "/admin/page") {
      const name = Object.hasOwn(PAGES, text("name"))
        ? text("name")
        : "about";

      await save(env, (d) => {
        ensureData(d);
        d.pages[name] = text("body");
        delete d.pageDrafts[name];
      });

      return redirect("/" + name);
    }
    if (url.pathname === "/admin/delete") {
      await save(env, (d) => { d.posts = d.posts.filter((p) => p.id !== text("id")); });
      return redirect("/admin");
    }
    if (url.pathname === "/admin/post") {
      const added = {};
      if (files("cover")[0]) added.cover = await upload(env, files("cover")[0], true);
      if (files("download")[0]) { added.download = await upload(env, files("download")[0]); }
      const images = [];
      for (const f of files("images")) images.push(await upload(env, f, true));
      let result;
      await save(env, (d) => {
        result = savePostData(d, { id: text("id"), title: text("title"), section: text("section"), body: text("body"), link: text("link"), category: text("category"), tags: text("tags").split(",").map(x=>cleanText(x,40)).filter(Boolean), publishAt: text("publishAtIso") || text("publishAt"), draft: !!form.get("draft") || !!text("publishAt") });
        const p = d.posts.find((x) => x.id === result.id);
        if (d.editDrafts) delete d.editDrafts[result.id];
        for (const k of ["cover", "download"]) if (form.get("remove_" + k)) delete p[k];
        if (form.get("remove_images")) p.images = [];
        Object.assign(p, added, { images: [...p.images, ...images] });
      });
      return redirect(form.get("draft") ? "/admin/preview/" + result.slug : "/post/" + result.slug);
    }
    return new Response("Not found", { status: 404 });
  }

  const { data } = await load(env);
  if (url.pathname === "/admin/edit") {
    const p = data.posts.find((x) => x.id === url.searchParams.get("id"));
    const pending = p && data.editDrafts?.[p.id];
    return p ? adminPage(postForm({...p,...pending,_categories:data.categories||[],_tags:data.tags||[]})) : adminPage(postForm({_categories:data.categories||[],_tags:data.tags||[]}));
  }
  if (url.pathname === "/admin/page") {
    const wanted = url.searchParams.get("name");
    const name = Object.hasOwn(PAGES, wanted) ? wanted : "about";
    const raw =
  data.pageDrafts?.[name]?.body ??
  data.pages[name] ??
  defaults[name];

return adminPage(`
<section class="admin-panel editor-panel">

  <div class="admin-heading">
    <div>
      <p class="eyebrow">SOKRUCIAL / STUDIO / SITE CONTENT</p>
      <h1>Edit ${PAGES[name]}</h1>
      <p class="muted">
        Edit your static page using the visual editor or Markdown.
      </p>
    </div>
    <a class="admin-link" href="/admin">← Dashboard</a>
  </div>

  <form
    class="admin editor-form"
    id="page-editor-form"
    method="post"
    action="/admin/page"
  >

    <input type="hidden" name="name" value="${name}">

    <div class="block-palette">
      <strong>ADD CONTENT BLOCK</strong>

      <button type="button" data-page-insert="h2">
        Heading
      </button>

      <button type="button" data-page-insert="blockquote">
        Quote
      </button>

      <button type="button" data-page-insert="ul">
        Bullet list
      </button>

      <button type="button" data-page-insert="figure">
        Image block
      </button>

      <span>
        Drag images from your Media Library into the editor.
      </span>

      <a class="admin-link"
         href="/admin/media"
         target="_blank"
         rel="noopener">
        Open media library ↗
      </a>
    </div>

    <div class="editor-toolbar"
         role="toolbar"
         aria-label="Page text formatting">

      <button type="button" data-page-command="bold">
        <b>B</b>
      </button>

      <button type="button" data-page-command="italic">
        <i>I</i>
      </button>

      <button type="button"
              data-page-command="formatBlock"
              data-value="h2">
        H2
      </button>

      <button type="button"
              data-page-command="formatBlock"
              data-value="blockquote">
        Quote
      </button>

      <button type="button"
              data-page-command="insertUnorderedList">
        • List
      </button>

      <button type="button" data-page-command="createLink">
        Link
      </button>

      <button type="button"
              id="page-editor-mode"
              aria-pressed="false">
        Markdown mode
      </button>

    </div>

    <div
      id="page-visual-editor"
      class="visual-editor"
      contenteditable="true"
      role="textbox"
      aria-multiline="true"
      aria-label="${PAGES[name]} page content"
    >${format(raw)}</div>

    <textarea
      id="page-markdown-editor"
      name="body"
      rows="18"
      aria-label="Markdown source"
      hidden
    >${esc(raw)}</textarea>
    
<p class="editor-help">
  Your work autosaves privately while you edit. Select Preview to check
  your changes without publishing them. Select Save page when you're
  ready to update the live page.
</p>

    <p
      id="page-save-status"
      class="save-status"
      role="status"
      aria-live="polite"
    >
      Changes not yet saved
    </p>

    <div class="editor-actions">
      <button
        class="admin-button primary"
        type="submit"
      >
        Save page
      </button>
    </div>

  </form>
</section>
`);
  }
  const rows = data.posts.map((p) => `<article class="post-row"><div><strong>${esc(p.title || "Untitled")}</strong><small>${p.scheduled ? `Scheduled for ${esc(p.publishAt || "")}` : p.draft ? "Draft" : "Published"} · ${esc(p.date || "")}</small></div><div class="row-actions"><a class="admin-link" href="/admin/edit?id=${p.id}">Edit</a><a class="admin-link" href="/admin/preview/${p.slug}">Preview</a><form method="post" action="/admin/delete"><input type="hidden" name="id" value="${p.id}"><label class="checkline"><input type="checkbox" required> Confirm</label><button class="text-button">Delete</button></form></div></article>`).join("");
  return layout("Admin", "/admin", `<aside class="admin-sidebar"><a class="admin-brand" href="/admin">SOKRUCIAL <span>STUDIO</span></a><a class="active" href="/admin">Dashboard</a><a href="/admin">All posts</a><a href="/admin/edit">Create post</a><a href="/admin/media">Media library</a><a href="/admin/taxonomy">Categories &amp; tags</a><a href="/admin/comments">Comments</a><div class="sidebar-label">SITE CONTENT</div><a href="/admin/page?name=about">About page</a><a href="/admin/page?name=faqs">FAQs</a><a href="/admin/page?name=privacy">Privacy policy</a><form method="post" action="/admin/logout"><button class="admin-logout">Sign out ↗</button></form></aside><main class="admin-main"><div class="admin-topline"><span>YOUR WORKSPACE / OVERVIEW</span><a class="admin-button primary" href="/admin/edit">+ New post</a></div><section class="admin-panel"><p class="eyebrow">CONTENT OVERVIEW</p><h1>Dashboard</h1><div class="stat-grid"><div><strong>${data.posts.length}</strong><span>Total posts</span></div><div><strong>${data.posts.filter((p) => p.draft).length}</strong><span>Drafts</span></div><div><strong>${data.posts.filter((p) => !p.draft).length}</strong><span>Published</span></div></div></section><section class="admin-panel"><div class="admin-heading"><h2>Recent posts</h2><a class="admin-link" href="/admin/edit">Create new →</a></div>${rows || "<p class=muted>No posts yet. Create your first one.</p>"}</section></main>`, data.posts.filter((p) => !p.draft));
}

/* ---------- uploaded files ---------- */
async function serveFile(env, path) {
  let key;
  try { key = decodeURIComponent(path.slice(1)); } catch { return new Response("Not found", { status: 404 }); }
  const obj = await env.BUCKET.get(key);
  if (!obj) return new Response("Not found", { status: 404 });
  const name = key.split("/").pop();
  const image = IMAGE_TYPES[name.split(".").pop().toLowerCase()];
  return new Response(obj.body, { headers: {
    "content-type": image || "application/octet-stream",
    "content-disposition": image ? "inline" : `attachment; filename="${name}"`,
    "x-content-type-options": "nosniff", "cache-control": "public, max-age=31536000" } });
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const path = url.pathname.replace(/\/+$/, "") || "/";
    try {
      if (path.startsWith("/files/")) return await serveFile(env, path);
      if (path === "/admin" || path.startsWith("/admin/")) {
                // Private preview for static pages.
        if (path.startsWith("/admin/page-preview/")) {
          if (!(await signedIn(request, env))) {
            return redirect("/admin");
          }

          const name = path.slice("/admin/page-preview/".length);

          if (!Object.hasOwn(PAGES, name)) {
            return adminPage(
              "<h1>Preview unavailable</h1><p>That page could not be found.</p>",
              404
            );
          }

          const { data } = await load(env);
          ensureData(data);

          const body =
            data.pageDrafts?.[name]?.body ??
            data.pages[name] ??
            defaults[name];

          const banner = `
            <div class="preview-banner">
              PRIVATE PREVIEW · Not visible to visitors
              <a href="/admin/page?name=${encodeURIComponent(name)}">
                Return to editor
              </a>
            </div>
          `;

          const preview = layout(
            `${PAGES[name]} · Private preview`,
            `/${name}`,
            `${banner}<article class="box">
              <h1>${esc(PAGES[name])}</h1>
              ${format(body)}
            </article>`,
            data.posts.filter(
              p => !p.draft &&
                (!p.scheduled || new Date(p.publishAt).getTime() <= Date.now())
            ),
            200,
            { noindex: true }
          );

          return new Response(await preview.text(), {
            status: 200,
            headers: {
              "content-type": "text/html; charset=utf-8",
              "cache-control": "private, no-store",
              "x-robots-tag": "noindex, nofollow"
            }
          });
        }
        if (path.startsWith("/admin/preview/") && !(await signedIn(request, env))) return redirect("/admin");
        if (path.startsWith("/admin/preview/")) {
          const { data } = await load(env);
          const original = data.posts.find((x) => x.slug === path.slice("/admin/preview/".length));
          const p = original ? {...original,...(data.editDrafts?.[original.id]||{})} : null;
          if (!p) return adminPage("<h1>Preview unavailable</h1><p>This post could not be found.</p>", 404);
          const download = p.download ? `<p><a class="button" href="${esc(p.download)}">Download ${esc(p.download.split("/").pop())}</a></p>` : "";
          const external = p.link ? `<p><a class="button" href="${esc(p.link)}">Get the download</a></p>` : "";
          const html = `<div class="preview-banner">PRIVATE PREVIEW · Not visible to visitors <a href="/admin/edit?id=${p.id}">Return to editor</a></div><article class="box"><h1>${esc(p.title)}</h1>${meta(p)}${cover(p)}${format(p.body)}${(p.images || []).map((i) => `<p><img src="${esc(i)}" alt=""></p>`).join("")}${download}${external}</article>`;
          return respond(`<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="robots" content="noindex,nofollow"><meta name="viewport" content="width=device-width"><title>Private preview · ${esc(p.title)}</title><link rel="stylesheet" href="/style.css">${path.startsWith("/post/") ? '<script src="https://accounts.google.com/gsi/client" async defer></script><script src="/comments.js" defer></script>' : ""}</head><body><div class="wrap">${html}</div></body></html>`, 200, { "cache-control": "private, no-store" });
        }
        return await admin(request, env, url);
      }
      if (path === "/comment" && request.method === "POST") {
        const form=await request.formData(); if(String(form.get("website")||"")) return redirect("/");
        const postId=cleanText(form.get("postId"),80), body=cleanText(form.get("body"),2000), identity=String(form.get("identity")||"anonymous");
        if(!body || body.length<2) return new Response("A comment is required.",{status:400});
        let displayName, identityType="anonymous";
        if(identity==="google") { const token=String(form.get("credential")||""); const nickname=cleanText(form.get("nickname"),32); if(!nickname) return new Response("Choose a public nickname for your Google profile.",{status:400}); await verifyGoogle(token,env); displayName=nickname; identityType="google"; }
        else { const n=Number(crypto.getRandomValues(new Uint32Array(1))[0])%900000+100000; displayName=`KRU Member #${n}`; }
        const {data}=await load(env); if(!data.posts.some(p=>p.id===postId&&!p.draft)) return new Response("Post not found.",{status:404});
        await save(env,d=>{ensureData(d); d.comments.push({id:crypto.randomUUID(),postId,body,displayName,identityType,status:"pending",date:new Date().toLocaleDateString("en-US",{timeZone:"America/Chicago",dateStyle:"long"})});});
        return respond(`<!doctype html><html><head><meta charset="utf-8"><meta name="robots" content="noindex"><link rel="stylesheet" href="/style.css"><title>Comment received</title></head><body><div class="wrap"><article class="box"><h1>Thanks for stopping by.</h1><p>Your comment is awaiting moderation.</p><a class="button" href="/post/${esc(data.posts.find(p=>p.id===postId).slug)}">Return to post</a></article></div></body></html>`,200,{"cache-control":"no-store"});
      }
      const { data } = await load(env); ensureData(data);
      const posts = data.posts.filter((p) => !p.draft && (!p.scheduled || new Date(p.publishAt).getTime() <= Date.now()));
      const page = Math.max(1, parseInt(url.searchParams.get("page")) || 1);
      if (path === "/") return listing("Homepage", "/", posts, posts, page);
      if (path === "/robots.txt") {
        return new Response(`User-agent: *\nDisallow: /admin\n\nSitemap: ${SITE}/sitemap.xml\n`, { headers: { "content-type": "text/plain" } });
      }
      if (path === "/sitemap.xml") {
        const sections = [...new Set(posts.flatMap((p) => [p.section.split("/")[0], p.section]))].map((x) => `/category/${x}`);
        const urls = ["/", "/about", "/faqs", "/privacy", ...sections, ...posts.map((p) => `/post/${p.slug}`)];
        return new Response(`<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${urls.map((u) => `<url><loc>${esc(SITE + u)}</loc></url>`).join("")}</urlset>`, { headers: { "content-type": "application/xml" } });
      }
      const name = path.slice(1);
      if (Object.hasOwn(PAGES, name)) {
        const title = PAGES[name];
        return layout(title, path, `<article class="box"><h1>${title}</h1>${format(data.pages[name] ?? defaults[name])}</article>`, posts);
      }
      if (path === "/search") {
        const q = (url.searchParams.get("q") || "").toLowerCase();
        return listing("Search results", path, posts.filter((p) => (p.title + " " + p.body).toLowerCase().includes(q)).slice(0, PER_PAGE), posts, 1);
      }
      const cat = path.match(/^\/category\/(sims-[1-4])(?:\/([a-z-]+))?$/);
      if (cat && (!cat[2] || TOPICS.some((t) => t[0] === cat[2]))) {
        const section = cat[2] ? `${cat[1]}/${cat[2]}` : cat[1];
        const topics = cat[2] ? "" : `<p>Topics:</p><ul class="topics">${TOPICS.map(([t, l]) => `<li><a href="/category/${cat[1]}/${t}">${l}</a></li>`).join("")}</ul>`;
        return listing(sectionName(section), path, posts.filter((p) => p.section === section || p.section.startsWith(section + "/")), posts, page, topics);
      }
      const customCat = path.match(/^\/category\/custom\/([a-z0-9-]+)$/);
      if (customCat) return listing(customCat[1].replace(/-/g," "), path, posts.filter(p=>slugify(p.category||"")===customCat[1]), posts, page);
      const tagPath = path.match(/^\/tag\/([a-z0-9-]+)$/);
      if (tagPath) return listing(`Tag: ${tagPath[1].replace(/-/g," ")}`, path, posts.filter(p=>(p.tags||[]).some(t=>slugify(t)===tagPath[1])), posts, page);
      if (path.startsWith("/post/")) {
        const slug = path.slice(6);
        const p = data.posts.find((x) => x.slug === slug);
        if (p && (!p.draft || (env.ADMIN_PASSWORD && (await signedIn(request, env))))) {
          const download = p.download ? `<p><a class="button" href="${esc(p.download)}">Download ${esc(p.download.split("/").pop())}</a></p>` : "";
          const link = p.link ? `<p><a class="button" href="${esc(p.link)}">Get the download</a></p>` : "";
          return layout(p.title, path, `<article class="box"><h1>${esc(p.title)}</h1>${meta(p)}${p.category ? `<p class="meta">Filed under: <a href="/category/custom/${slugify(p.category)}">${esc(p.category)}</a></p>` : ""}${p.tags?.length ? `<p class="meta">Tags: ${p.tags.map(t=>`<a href="/tag/${slugify(t)}">${esc(t)}</a>`).join(" · ")}</p>` : ""}${cover(p)}${format(p.body)}${p.images.map((i) => `<p><img src="${esc(i)}" alt=""></p>`).join("")}${download}${link}${commentMarkup(publicComments(data,p.id), env.GOOGLE_CLIENT_ID || "").replace("__POST_ID__",esc(p.id))}</article>`, posts, 200, {
            description: p.body.replace(/\[([^\]]+)\]\([^)]*\)/g, "$1").replace(/[#*]/g, "").replace(/\s+/g, " ").trim().slice(0, 155),
            image: p.cover || null });
        }
      }
      return layout("Not found", path, '<div class="box"><h1>Page not found</h1></div>', posts, 404);
    } catch (err) {
      console.error(err);
      return layout("Something went wrong", path, `<div class="box"><h1>Something went wrong</h1><p>${esc(err.message)}</p></div>`, [], 500);
    }
  },
  async scheduled(controller, env, ctx) {
    const {data}=await load(env); ensureData(data); const now=Date.now();
    if (!data.posts.some(p=>p.scheduled && p.publishAt && new Date(p.publishAt).getTime()<=now)) return;
    await save(env, d => { ensureData(d); for(const p of d.posts){ if(p.scheduled && p.publishAt && new Date(p.publishAt).getTime()<=now){p.draft=false;p.scheduled=false;p.publishedAt=new Date().toISOString();} } });
  },
};
