import catalog from '../catalog';

const main = document.querySelector('#main');
const dialog = document.querySelector('#dialog');
const dialogBody = document.querySelector('#dialog-body');
const categories = ['All items', 'Rare', 'P2W'];
const examples = [
  ['Elytra', 'Rare', 1, 'Offer rare gear', 'elytra'],
  ['Enchanted golden apple', 'Rare', 1, 'Offer a rare item', 'apple'],
  ['Nether star', 'Rare', 1, 'Offer rare gear', 'star'],
].map(([item, category, quantity, wants, icon]) => ({ item, category, quantity, wants, icon, sample: true }));
let user;
let listingGrid;
let playerProfile;
let headingAnimations;
let offerEditor;
let discordEnabled;
let discordLink;
let tradeNotifications;
let notificationsAvailable;
let reviewListings = [];
let selectedCategory = 'All items';
let version = 0;
let noticeTimer;
const escapeHtml = value => String(value ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const icon = id => `<svg aria-hidden="true" viewBox="0 0 32 32"><use href="/items.svg#${id}"></use></svg>`;
const button = (label, action, style = 'outline') => `<button type="button" class="${style}" data-action="${action}">${label}</button>`;
const empty = text => `<div class="empty">${text}</div>`;
const tag = text => `<span class="tag">${escapeHtml(text)}</span>`;
const go = route => { if (location.pathname === '/' && location.hash === '#' + route) render(); else location.assign('/#' + route); };

async function api(path, body) {
  const response = await fetch('/api' + path, body === undefined ? {} : {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body),
  });
  const result = await response.json();
  if (!response.ok) throw new Error(result.error || 'Request failed.');
  return result;
}
function notify(message) {
  const el = document.querySelector('#notice');
  clearTimeout(noticeTimer);
  el.textContent = message;
  noticeTimer = setTimeout(() => { el.textContent = ''; }, 5000);
}
function openDialog(title, content) {
  offerEditor?.dispose();
  offerEditor = undefined;
  document.querySelector('#dialog-title').textContent = title;
  dialogBody.innerHTML = content;
  if (!dialog.open) dialog.showModal();
}
function form(title, fields, submit, handler, extra = '') {
  openDialog(title, `<form>${fields}<p class="form-error" role="alert" hidden></p><button class="primary">${submit}</button></form>${extra}`);
  const element = dialogBody.querySelector('form');
  element.addEventListener('submit', async event => {
    event.preventDefault();
    const submitButton = element.querySelector('button');
    const errorElement = element.querySelector('.form-error');
    errorElement.hidden = true;
    submitButton.disabled = true;
    try {
      await handler(Object.fromEntries(new FormData(element)));
      dialog.close();
      await render();
    } catch (error) {
      errorElement.textContent = error.message;
      errorElement.hidden = false;
    } finally {
      submitButton.disabled = false;
    }
  });
}
async function auth() {
  try { location.assign((await api('/discord/login', {})).url); } catch (error) { notify(error.message); }
}
function setIgn() {
  form('Set your Minecraft IGN', '<label>Minecraft IGN<input name="ign" pattern="[A-Za-z0-9_]{3,16}" required maxlength="16"></label><p class="muted">Your IGN is self-reported and appears on your listings.</p>', 'Save IGN', values => api('/profile', values));
}
function createListing() {
  if (!user) return auth();
  if (!user.ign) return setIgn();
  form('Submit an item for review', `<label>Category<select name="category"><option>Rare</option><option>P2W</option></select></label>
    <label>Find an item<input type="search" id="catalog-search" placeholder="Search the rare item catalog"></label>
    <div class="item-selection"><svg aria-hidden="true" viewBox="0 0 32 32"><use id="catalog-icon" href="/items.svg#elytra"></use></svg>
    <label>Catalog item<select name="catalogId" required></select></label></div>
    <label id="other-item" hidden>Item name<input name="item" minlength="2" maxlength="64" placeholder="Exact in-game name"></label>
    <label>Custom name<input name="customName" maxlength="64" placeholder="Optional"></label>
    <label>Quantity<input type="number" name="quantity" min="1" max="100000" value="1" required></label>
    <label>Enchantments<textarea name="enchantments" maxlength="1200" placeholder="One per line, for example Sharpness:5"></textarea></label>
    <label>Durability remaining (%)<input type="number" name="durability" min="0" max="100" placeholder="Optional"></label>
    <label>Rarity or shop origin<textarea name="rarityReason" required minlength="10" maxlength="300" placeholder="Explain how it was obtained or identify the shop item"></textarea></label>
    <label>Looking for<input name="wants" required minlength="2" maxlength="100" placeholder="What would you trade it for?"></label>
    <label>Notes<textarea name="notes" maxlength="500" placeholder="Optional trade terms"></textarea></label>
    <label>Item screenshot<input name="screenshot" type="file" accept="image/png,image/jpeg,image/webp" required></label>
    <p class="muted">Show the item and its tooltip in your inventory. Make the quantity, name and enchantments readable. PNG, JPEG or WebP up to 2 MB. Approved screenshots become public.</p>`,
    'Submit for review', async ({ screenshot, enchantments, durability, ...values }) => {
      if (!(screenshot instanceof File) || !screenshot.size || screenshot.size > 2 * 1024 * 1024) throw new Error('Attach a screenshot up to 2 MB.');
      const image = await new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(reader.result);
        reader.onerror = () => reject(new Error('The screenshot could not be read.'));
        reader.readAsDataURL(screenshot);
      });
      const parsed = enchantments.split('\n').map(line => line.trim()).filter(Boolean).map(line => {
        const match = /^(.+):\s*(\d+)$/.exec(line);
        if (!match) throw new Error('Enter each enchantment as Name:Level, one per line.');
        return { name: match[1].trim(), level: Number(match[2]) };
      });
      await api('/listings', { ...values, screenshot: image, enchantments: parsed, durability: durability === '' ? null : Number(durability), quantity: Number(values.quantity) });
      notify('Submitted. Staff will check eligibility and the screenshot before publishing.');
    });
  const category = dialogBody.querySelector('[name="category"]');
  const search = dialogBody.querySelector('#catalog-search');
  const select = dialogBody.querySelector('[name="catalogId"]');
  const custom = dialogBody.querySelector('#other-item');
  function syncSelection() {
    const entry = catalog.find(item => item.id === select.value);
    custom.hidden = !entry?.custom;
    custom.querySelector('input').required = Boolean(entry?.custom);
    dialogBody.querySelector('#catalog-icon').setAttribute('href', '/items.svg#' + (entry?.icon || 'book'));
  }
  function filterCatalog() {
    const previous = select.value;
    search.disabled = category.value === 'P2W';
    const list = catalog.filter(item => search.disabled ? item.id === 'server-item' : item.name.toLowerCase().includes(search.value.trim().toLowerCase()));
    select.replaceChildren(...list.map(item => new Option(item.name, item.id)));
    if (list.some(item => item.id === previous)) select.value = previous;
    syncSelection();
  }
  search.addEventListener('input', filterCatalog);
  category.addEventListener('change', filterCatalog);
  select.addEventListener('change', syncSelection);
  filterCatalog();
}
function itemFacts(details) {
  if (!details) return '';
  const enchantments = (details.enchantments || []).map(({ name, level }) => `${escapeHtml(name)} ${level}`).join(' · ');
  return `<div class="item-facts">
    ${details.customName ? `<p><strong>Custom name</strong> ${escapeHtml(details.customName)}</p>` : ''}
    ${enchantments ? `<p><strong>Enchantments</strong> ${enchantments}</p>` : ''}
    ${details.durability != null ? `<p><strong>Durability</strong> ${escapeHtml(details.durability)}%</p>` : ''}
    <p><strong>Rarity or shop origin</strong> ${escapeHtml(details.rarityReason || 'Not recorded for this legacy agreement.')}</p></div>`;
}
const screenshotImage = id => `<a href="/api/listings/${id}/screenshot" target="_blank" rel="noopener"><img class="item-screenshot" src="/api/listings/${id}/screenshot" alt="Seller’s in-game item screenshot"></a>`;
function listingDetails(listing) {
  openDialog(listing.item, `<p>${listing.quantity.toLocaleString()} available · ${escapeHtml(listing.category)}</p>
    <div class="want"><small>Looking for</small>${escapeHtml(listing.wants)}</div>
    ${listing.details ? itemFacts(listing.details) + screenshotImage(listing.id) : ''}
    ${listing.notes ? `<p>${escapeHtml(listing.notes)}</p>` : ''}
    ${listing.sample ? '<p class="muted">This is an example card. Live listings appear as members publish them.</p>' :
    `<p class="muted">Seller IGN · ${escapeHtml(listing.seller)} (self-reported)</p>
    ${user?.id === listing.seller_id ? '<p class="muted">Manage this listing in My trades.</p>' : button('Make an offer', 'offer', 'primary')}`}`);
  dialogBody.querySelector('[data-action="offer"]')?.addEventListener('click', () => {
    if (!user) return auth();
    if (!user.ign) return setIgn();
    showOfferEditor(listing);
  });
}
function showOfferEditor(listing, room) {
  const currentItems = room?.proposals.find(proposal => proposal.version === room.trade.version)?.items || [];
  openDialog(room ? 'Send a structured counteroffer' : 'Make an item offer', '<div id="offer-editor"></div>');
  offerEditor = mountOfferBuilder(dialogBody.querySelector('#offer-editor'), {
    initialItems: currentItems, sellerDescription: `${listing.quantity} × ${listing.item}`,
    onSubmit: async payload => {
      const response = room ? await api(`/trades/${room.trade.id}/counter`, { ...payload, version: room.trade.version }) :
        await api(`/listings/${listing.id}/request`, payload);
      dialog.close();
      if (room) await render();
      else location.assign('/trade/' + response.tradeId);
    },
  });
}
function marketplace(listings) {
  const records = listings.length ? listings.map(listing => {
    const details = JSON.parse(listing.details);
    return { ...listing, details, icon: catalog.find(item => item.id === details.catalogId)?.icon };
  }) : examples;
  main.innerHTML = `<section class="hero"><div class="hero-art"><img src="/banner.png" alt="Official BananaSMP banner"></div>
    <div class="hero-copy"><div class="eyebrow"><i class="dot"></i> Minecraft Java · Player marketplace</div>
    <div data-reveal-heading="hero"></div>
    <p>Browse rare gear and P2W items with screenshots reviewed by BananaSMP staff.</p>
    <div class="actions"><a class="primary" href="#browse">Browse items ↓</a>${button('+ Post a listing', 'new')}</div></div></section>
    <div class="section-head" id="browse"><div><div class="eyebrow">The exchange</div><div data-reveal-heading="Browse listings"></div>
    <p>${listings.length ? 'Find your next trade by item, category, or seller.' : 'Example listings are shown until players post live offers.'}</p></div></div>
    <div class="controls"><input id="search" type="search" aria-label="Search listings" placeholder="Search items, offers, or players…">
    <select id="sort" aria-label="Sort listings"><option value="new">Newest first</option><option value="name">Item name</option><option value="quantity">Most available</option></select></div>
    <div class="controls"><input id="enchant" type="search" aria-label="Enchantment" placeholder="Enchantment, e.g. Sharpness">
    <input id="enchant-level" type="number" min="1" max="255" aria-label="Minimum enchantment level" placeholder="Minimum level"></div>
    <div class="tabs" aria-label="Filter by category">${categories.map(c => `<button class="tab" data-category="${c}" aria-pressed="${c === selectedCategory}">${c}</button>`).join('')}</div>
    <div id="listing-results" aria-live="polite"></div>`;
  const search = main.querySelector('#search');
  const sort = main.querySelector('#sort');
  const enchant = main.querySelector('#enchant');
  const level = main.querySelector('#enchant-level');
  const results = main.querySelector('#listing-results');
  const grid = mountListingGrid(results, listingDetails);
  listingGrid = grid;
  function filter() {
    if (listingGrid !== grid) return;
    const query = search.value.trim().toLowerCase();
    const enchantment = enchant.value.trim().toLowerCase();
    const filtered = records.map((entry, index) => ({ entry, index })).filter(({ entry }) =>
      (selectedCategory === categories[0] || selectedCategory === entry.category) &&
      [entry.item, entry.wants, entry.seller, entry.details?.customName].some(value => value?.toLowerCase().includes(query)) &&
      ((!enchantment && !level.value) || entry.details?.enchantments.some(e => e.name.toLowerCase().includes(enchantment) && e.level >= Number(level.value))));
    if (sort.value === 'name') filtered.sort((a, b) => a.entry.item.localeCompare(b.entry.item));
    if (sort.value === 'quantity') filtered.sort((a, b) => b.entry.quantity - a.entry.quantity);
    grid.show(filtered);
  }
  search.addEventListener('input', filter);
  enchant.addEventListener('input', filter);
  level.addEventListener('input', filter);
  sort.addEventListener('change', filter);
  main.querySelectorAll('[data-category]').forEach(tab => tab.addEventListener('click', () => {
    selectedCategory = tab.dataset.category;
    main.querySelectorAll('[data-category]').forEach(item => item.setAttribute('aria-pressed', String(item === tab)));
    filter();
  }));
  filter();
}
function row(title, detail, actions = '') {
  return `<article class="row"><div><strong>${title}</strong><p>${detail}</p></div><div class="actions">${actions}</div></article>`;
}
const active = status => ['pending', 'accepted'].includes(status);
function tradeRow(trade) {
  return row(`${escapeHtml(trade.item)} ${tag(trade.dispute_status === 'open' ? 'Disputed · paused' : trade.status)}`,
    `${escapeHtml(trade.buyer)} ↔ ${escapeHtml(trade.seller)} · ${escapeHtml(trade.current_offer)}`,
    `<a class="outline" href="/trade/${trade.id}">Open trade room ↗</a>`);
}
function tradeRoom(data) { renderTradeRoom(data, { main, user, escapeHtml, tag, button, row, itemFacts }); }

function desk(data) {
  main.innerHTML = `<div class="page-head"><div class="eyebrow">Player workspace</div><h1 class="page-title">My trades</h1>
    <p class="muted">Agree on terms here. Confirm only after the exchange takes place in-game.</p></div>
    ${user.ign ? '<div id="player-profile"></div>' : ''}
    <div class="rows">${row('Discord account', discordLink
      ? `${escapeHtml(discordLink.username)} · ${discordLink.verified ? 'Discord Verified' : 'Run /verify in BananaSMP Discord to trade'} · Last checked ${new Date(discordLink.checked * 1000).toLocaleString()}`
      : 'Sign in again to refresh your BananaSMP member role.',
      discordEnabled ? button('Recheck Discord', 'login') : '')}</div>
    <div class="rows">${row('Discord trade updates', tradeNotifications ? 'Enabled · Offers, counteroffers, and dispute updates' : 'Off · Opt in to receive private trade updates.',
      notificationsAvailable || tradeNotifications ? button(tradeNotifications ? 'Disable updates' : 'Enable updates', 'trade-notifications') : '')}</div>
    ${!user.ign ? '<div class="rows">' + row('Minecraft profile', 'Set your in-game name before trading.', button('Set IGN', 'set-ign', 'primary')) + '</div>' : ''}
    <div class="section-head"><h2>Requests</h2></div><div class="rows">${data.trades.map(t => tradeRow(t)).join('') || empty('No trade requests yet.')}</div>
    <div class="section-head"><div><h2>My listings</h2><p>${data.slots.used} of ${data.slots.limit} listing slots used</p></div>${button('+ Post a listing', 'new', 'primary')}</div>
    <div class="rows">${data.listings.map(l => row(`${escapeHtml(l.item)} ${tag(l.details ? l.status : 'Legacy · resubmit')}`, `${l.quantity} available · Wants ${escapeHtml(l.wants)}${l.review_note ? ' · ' + escapeHtml(l.review_note) : ''}`,
    ['open', 'review'].includes(l.status) ? button('Withdraw', `listings/${l.id}/withdraw`) : '')).join('') || empty('Your listings will appear here.')}</div>`;
  if (user.ign) playerProfile = mountPlayerProfile(document.querySelector('#player-profile'), user.ign);
}
function admin(data) {
  reviewListings = data.listings.filter(l => l.status === 'review');
  const sections = {
    'Item review': reviewListings.map(l => row(`#${l.id} · ${escapeHtml(l.item)} ${tag(l.category)}`,
      `${escapeHtml(l.seller)} · ${l.quantity} available`, button('Review screenshot', `review:${l.id}`, 'primary'))),
    Listings: data.listings.map(l => row(`#${l.id} · ${escapeHtml(l.item)} ${tag(l.status)}`,
      `${escapeHtml(l.seller)} · ${l.quantity} available · Wants ${escapeHtml(l.wants)}`,
      ['open', 'reserved'].includes(l.status) ? button('Hide', `listings/${l.id}/hide`, 'outline danger') :
        l.status === 'hidden' && l.details ? button('Restore', `listings/${l.id}/restore`) : '')),
    Trades: data.trades.map(tradeRow),
    Disputes: data.trades.filter(t => t.dispute_status).sort((a, b) => Number(b.dispute_status === 'open') - Number(a.dispute_status === 'open'))
      .map(t => row(`#${t.id} · ${escapeHtml(t.item)} ${tag(t.dispute_status)}`, `${escapeHtml(t.buyer)} ↔ ${escapeHtml(t.seller)}`, button('Review case', `case:${t.id}`))),
    Members: data.users.map(u => row(`${escapeHtml(u.ign || u.username || 'Legacy account')} ${tag(u.suspended ? 'suspended' : u.role)}`, escapeHtml(u.username ? '@' + u.username : 'Discord connection pending'),
      u.role === 'admin' ? '' : button(u.suspended ? 'Reinstate' : 'Suspend', `admin/users/${u.id}/${u.suspended ? 'reinstate' : 'suspend'}`, u.suspended ? 'outline' : 'outline danger'))),
    'Audit log': data.audit.map(a => row(`${escapeHtml(a.action)} · #${a.target}`, `${escapeHtml(a.ign)} · ${new Date(a.created * 1000).toLocaleString()}`)),
  };
  main.innerHTML = `<div class="page-head"><div class="eyebrow">Staff workspace</div><h1 class="page-title">Marketplace administration</h1>
    <p class="muted">Moderate listings, resolve active trades, and manage member access.</p></div>
    <div class="metrics">${Object.entries(sections).map(([name, items]) => `<div class="metric"><strong>${items.length}</strong>${name}</div>`).join('')}</div>
    <div class="tabs">${Object.keys(sections).map((name, i) => `<button class="tab" data-section="${name}" aria-pressed="${i === 0}">${name}</button>`).join('')}</div><div class="rows" id="admin-rows"></div>`;
  function show(name) {
    main.querySelector('#admin-rows').innerHTML = sections[name].join('') || empty('Nothing to review here yet.');
    main.querySelectorAll('[data-section]').forEach(tab => tab.setAttribute('aria-pressed', String(tab.dataset.section === name)));
  }
  main.querySelectorAll('[data-section]').forEach(tab => tab.addEventListener('click', () => show(tab.dataset.section)));
  show('Item review');
}
function showListingReview(id) {
  const listing = reviewListings.find(l => l.id === Number(id));
  if (!listing) return;
  openDialog('Review ' + listing.item, `<p>${listing.quantity} × ${escapeHtml(listing.item)} · ${escapeHtml(listing.category)}</p>
    ${itemFacts(JSON.parse(listing.details))}${screenshotImage(id)}
    <p class="muted">Check that the item qualifies as Rare or P2W and that the screenshot clearly matches the listed name, quantity and details.</p>
    <div class="actions">${button('Approve listing', `approve-item:${id}`, 'primary')}${button('Reject listing', `reject-item:${id}`, 'outline danger')}</div>`);
}
async function showDispute(id) {
  const { trade, dispute, evidence } = await api('/disputes/' + id);
  const isOpen = dispute.status === 'open';
  const canResolve = user.role === 'admin' && ![trade.seller_id, trade.buyer_id].includes(user.id);
  openDialog('Dispute #' + id, `<p>${escapeHtml(trade.item)} ${tag(dispute.status)}</p>
    <p><strong>Reason</strong><br>${escapeHtml(dispute.reason)}</p>
    <h3>Evidence</h3>
    <div class="rows">${evidence.map(entry => row(escapeHtml(entry.ign), escapeHtml(entry.note) +
      (entry.url ? `<br><a class="evidence-link" href="${escapeHtml(entry.url)}" target="_blank" rel="noopener noreferrer">Open evidence link ↗</a>` : ''))).join('') || empty('No evidence added yet.')}</div>
    ${isOpen ? button('Add evidence', `evidence:${id}`) + (canResolve ? ' ' + button('Resolve dispute', `resolve:${id}:${trade.status}`, 'primary') : '') :
      `<p><strong>Decision · ${escapeHtml(dispute.decision)}</strong><br>${escapeHtml(dispute.resolution)}</p>`}`);
}
async function render() {
  listingGrid?.dispose();
  listingGrid = undefined;
  playerProfile?.dispose();
  playerProfile = undefined;
  headingAnimations?.dispose();
  headingAnimations = undefined;
  const current = ++version;
  const isAdminPage = location.pathname === '/admin';
  const room = /^\/trade\/(\d+)$/.exec(location.pathname);
  const [route, query] = isAdminPage ? ['admin', location.hash.slice(1)] : room ? ['room'] : (location.hash.slice(1) || 'market').split('?');
  const outcome = new URLSearchParams(query).get('discord');
  if (outcome) {
    history.replaceState(null, '', isAdminPage ? '/admin' : '/#desk');
    const messages = { linked: 'Signed in with Discord.', cancelled: 'Discord sign-in cancelled.', failed: 'Discord sign-in failed. Try again or ask staff to check the setup.', suspended: 'This marketplace account is suspended.' };
    notify(Object.hasOwn(messages, outcome) ? messages[outcome] : 'Discord linking did not finish.');
  }
  try {
    const session = await api('/session');
    if (current !== version) return;
    user = session.user;
    discordEnabled = session.discordEnabled;
    discordLink = session.discord;
    tradeNotifications = session.tradeNotifications;
    notificationsAvailable = session.notificationsAvailable;
    circularNavigation.show(user?.role === 'admin', route);
    accountControls.show(user, session.discord?.username);
    if ((route === 'desk' || room) && !user) {
      main.innerHTML = `<h1 class="page-title">My trades</h1><p class="muted">Sign in to view your listings and requests.</p><div class="section-head">${button('Sign in with Discord', 'login', 'primary')}</div>`;
      return;
    }
    if (room) {
      const data = await api('/trades/' + room[1]);
      if (current === version) tradeRoom(data);
      return;
    }
    if (route === 'guide') {
      main.innerHTML = `<div class="page-head"><div class="eyebrow">Minecraft Java</div><h1 class="page-title">Trading guide</h1></div><div class="rows">${row('01 · Verify in Discord', 'Join BananaSMP and run /verify. The website rechecks your Verified Member role when you post or offer.')}${row('02 · Agree on terms', 'Set your Minecraft IGN, browse listings, and make an offer. Use the trade room to review and counter offers.')}${row('03 · Exchange in Minecraft', 'Both players confirm after trading in-game. Open a dispute from the trade room if something goes wrong.')}</div>`;
      return;
    }
    if (route === 'admin' && user?.role !== 'admin') {
      main.innerHTML = user ? empty('Administrator access required.') : '<h1 class="page-title">Marketplace administration</h1><div class="section-head">' + button('Sign in with Discord', 'login', 'primary') + '</div>';
      return;
    }
    const data = await api(route === 'desk' ? '/me' : route === 'admin' ? '/admin' : '/listings');
    if (current === version) {
      (route === 'desk' ? desk : route === 'admin' ? admin : marketplace)(data);
      const listingId = new URLSearchParams(query).get('listing');
      if (route === 'market' && /^\d+$/.test(listingId || '')) {
        try {
          const listing = await api('/listings/' + listingId);
          if (current === version) listingDetails({ ...listing, details: JSON.parse(listing.details) });
        } catch (error) { if (current === version) notify(error.message); }
      }
      if (route === 'browse') document.querySelector('#browse')?.scrollIntoView();
    }
  } catch (error) {
    if (current === version) main.innerHTML = empty(escapeHtml(error.message));
  } finally {
    if (current === version) headingAnimations = mountHeadingAnimations(main);
  }
}
document.addEventListener('click', async event => {
  const control = event.target.closest('[data-action]');
  const action = control?.dataset.action;
  if (action === 'refresh-trade') return render();
  if (action?.startsWith('copy:')) {
    try { await navigator.clipboard.writeText(action.slice(5)); notify('Copied.'); } catch { notify('Could not copy. Select and copy the visible text.'); }
    return;
  }
  if (action === 'new') return createListing();
  if (action === 'login') return auth();
  if (action === 'set-ign') return setIgn();
  if (action === 'trade-notifications') {
    const enabled = !tradeNotifications;
    return form(enabled ? 'Enable Discord trade updates' : 'Disable Discord trade updates',
      `<p class="muted">${enabled ? 'BananaTrade will DM your connected Discord account with trade updates and links.' : 'BananaTrade will stop sending you website trade updates.'}</p>`,
      enabled ? 'Enable Discord DMs' : 'Disable Discord DMs', () => api('/preferences/trade-notifications', { enabled }));
  }
  const review = /^(review|approve-item|reject-item):(\d+)$/.exec(action || '');
  if (review) {
    const [, kind, id] = review;
    if (kind === 'review') return showListingReview(id);
    if (kind === 'reject-item') return form('Reject listing', '<label>Reason<textarea name="reason" required minlength="3" maxlength="300"></textarea></label>',
      'Reject listing', values => api(`/listings/${id}/reject`, values));
    return form('Approve listing', '<label class="check-label"><input type="checkbox" name="proof" required> I checked the screenshot, item details, and Rare or P2W eligibility.</label>',
      'Publish listing', values => api(`/listings/${id}/approve`, { proofReviewed: values.proof === 'on' }));
  }
  const offerAction = /^offer:(accept|decline|counter):(\d+):(\d+)$/.exec(action || '');
  if (offerAction) {
    const [, kind, id, revision] = offerAction;
    try {
      const room = await api(`/trades/${id}`);
      if (room.trade.status !== 'pending' || room.trade.version !== Number(revision)) { notify('The offer changed. Review the updated trade room.'); return render(); }
      if (kind === 'counter') return showOfferEditor(room.listing, room);
      if (kind === 'decline') return form('Decline this offer', '<p>This closes this request. It does not cancel other requests for the listing.</p>', 'Decline offer', () => api(`/trades/${id}/decline`, { version: Number(revision) }));
      const items = room.proposals.find(proposal => proposal.version === room.trade.version)?.items || [];
      if (!items.length) { notify('This older offer needs item details and screenshots. Send a counteroffer first.'); return; }
      const sellerItem = { ...room.listing.details, ...room.listing };
      return form('Review the complete agreement', `<p>Trade #${id} · Proposal v${revision}. Review every item, quantity, and screenshot.</p>
        <h3>Seller gives · ${escapeHtml(room.trade.seller)}</h3>${itemCard(sellerItem, { escapeHtml, tag, itemFacts })}
        <h3>Buyer gives · ${escapeHtml(room.trade.buyer)}</h3>${items.map(item => itemCard(item, { escapeHtml, tag, itemFacts })).join('')}
        <p class="muted">The full listing will be reserved. The website cannot transfer items or verify possession. Exchange manually inside Minecraft.</p>
        <label class="check-label"><input name="review" type="checkbox" required> I reviewed both sides, quantities, and screenshots and accept these exact terms.</label>`,
        'Accept and reserve listing', values => api(`/trades/${id}/accept`, { version: Number(revision), agreementReviewed: values.review === 'on' }));
    } catch (error) { notify(error.message); }
    return;
  }
  const caseAction = /^(case|dispute|evidence|resolve):(\d+)(?::(accepted|completed))?$/.exec(action || '');
  if (caseAction) {
    const [, kind, id, status] = caseAction;
    if (kind === 'case') {
      try { await showDispute(id); } catch (error) { notify(error.message); }
      return;
    }
    if (kind === 'dispute') return form('Open a dispute', '<p class="muted">Staff will review this case. An active trade will pause.</p><label>What happened?<textarea name="reason" required minlength="10" maxlength="1500"></textarea></label>', 'Open dispute', values => api(`/disputes/${id}/open`, values));
    if (kind === 'evidence') return form('Add evidence', '<label>Evidence note<textarea name="note" required minlength="3" maxlength="1500"></textarea></label><label>Evidence link (optional)<input name="url" type="url" maxlength="1000" placeholder="https://…"></label><p class="muted">Only trade participants and admins can view this case. Use links you can safely share with them.</p>', 'Add evidence', values => api(`/disputes/${id}/evidence`, values));
    return form('Resolve dispute', `<label>Decision<select name="decision">${status === 'accepted'
      ? '<option value="resume">Resume trade and reset confirmations</option><option value="cancel">Cancel trade and withdraw listing</option>'
      : '<option value="record">Record decision for completed trade</option>'}</select></label>
      <label>Decision notes<textarea name="resolution" required minlength="10" maxlength="1500"></textarea></label>`, 'Record decision', values => api(`/disputes/${id}/resolve`, values));
  }
  if (!action || !/^(listings|trades|admin\/users)\/\d+\//.test(action)) return;
  const label = control.textContent;
  form(label, '<p class="muted">Confirm this action to update the marketplace.</p>', label, async () => {
    await api('/' + action, {});
    notify('Marketplace updated.');
  });
});
document.querySelector('#close').addEventListener('click', () => dialog.close());
dialog.addEventListener('close', () => { offerEditor?.dispose(); offerEditor = undefined; });
const accountControls = mountAccountControls(document.querySelector('#account-control'), auth, async () => {
  try { await api('/logout', {}); notify('Signed out.'); go('market'); } catch (error) { notify(error.message); }
});
const circularNavigation = mountCircularNavigation(document.querySelector('#navigation-control'), createListing);
window.addEventListener('hashchange', render);
render();
import { mountListingGrid } from '../frontend/listing-grid';
import { mountAccountControls, mountPlayerProfile } from '../frontend/account-controls';
import { mountHeadingAnimations, mountCircularNavigation } from '../frontend/page-motion';
import { mountOfferBuilder } from '../frontend/offer-builder';
import { renderTradeRoom, itemCard } from '../frontend/trade-room';

