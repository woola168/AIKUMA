function bindTravelPage() {
  const page = document.querySelector('[data-module-page="travel"]');
  const get = id => document.getElementById(`travel-${id}`);
  const tripList = get('trip-list');
  const tripSelect = get('trip-select');
  const detail = get('detail');
  const dayInput = get('day');
  const importButton = get('import');
  const fileInput = get('import-file');
  const formatDay = new Intl.DateTimeFormat('zh-TW', {
    month: 'long', day: 'numeric', weekday: 'short', timeZone: 'UTC'
  });
  const cardTypes = new Map([
    ['arashi', '嵐'], ['food', '美食'], ['spot', '景點'], ['shop', '購物'], ['exp', '體驗']
  ]);
  let trips = [];
  let trip = null;
  let tripId = null;
  let day = '';
  let catalogLoaded = false;
  let requestVersion = 0;
  let retryAction;
  let cards = new Map();

  function setStatus(message = '', retry = null) {
    get('status').hidden = !message;
    get('message').textContent = message;
    get('retry').hidden = !retry;
    retryAction = retry;
  }

  function dateRange(item) {
    return item.start_date === item.end_date ? item.start_date : `${item.start_date} – ${item.end_date}`;
  }

  function renderTrips() {
    const focusedId = tripList.contains(document.activeElement)
      ? Number(document.activeElement.dataset.tripId) : null;
    tripList.replaceChildren();
    tripSelect.replaceChildren();
    for (const item of trips) {
      const active = item.id === tripId;
      tripSelect.add(new Option(item.name, item.id, false, active));
      const row = document.createElement('li');
      const button = document.createElement('button');
      button.type = 'button';
      button.dataset.tripId = item.id;
      button.className = 'travel-trip-link';
      button.setAttribute('aria-pressed', String(active));
      button.innerHTML = `
        <strong>${escapeHtml(item.name)}</strong>
        <span>${dateRange(item)}</span>
      `;
      row.append(button);
      tripList.append(row);
      if (focusedId === item.id) button.focus({ preventScroll: true });
    }
    get('layout').hidden = trips.length === 0;
    get('empty').hidden = trips.length !== 0;
  }

  function externalLink(value, label) {
    if (!value) return '';
    try {
      const url = new URL(value);
      if (url.protocol !== 'https:' && url.protocol !== 'http:') return '';
      return `<a href="${escapeHtml(url.href)}" target="_blank" rel="noopener noreferrer">${label}</a>`;
    } catch {
      return '';
    }
  }

  function cardMarkup(card, id) {
    const title = card?.title || `未提供卡片內容（${id}）`;
    const category = card?.type && (cardTypes.get(card.type) || card.type);
    const link = externalLink(card?.link, '開啟連結');
    return `
      <div class="travel-card-heading">
        <strong>${escapeHtml(title)}</strong>
        ${category ? `<span class="travel-card-type">${escapeHtml(category)}</span>` : ''}
      </div>
      ${card?.desc ? `<p class="travel-description">${escapeHtml(card.desc)}</p>` : ''}
      ${card?.price ? `<p>價格 ${escapeHtml(card.price)}</p>` : ''}
      ${link ? `<p class="travel-links">${link}</p>` : ''}
    `;
  }

  function renderDay() {
    dayInput.value = day;
    get('prev-day').disabled = day <= trip.start_date;
    get('next-day').disabled = day >= trip.end_date;
    const date = new Date(`${day}T00:00:00Z`);
    const index = Math.round((date - Date.parse(trip.start_date)) / 86400000);
    const label = trip.data.dayTitles?.[index]?.trim();
    const dateLabel = formatDay.format(date);
    get('day-number').textContent = dateLabel;
    get('day-heading').textContent = label || `第 ${index + 1} 天`;
    const entries = trip.data.plannerState?.[index] || [];
    get('activity-list').innerHTML = entries.map(entry => `
      <li class="travel-activity">
        <span class="travel-activity-time">${escapeHtml(entry.time) || '未定時間'}</span>
        <div class="travel-activity-body">${cardMarkup(cards.get(entry.id), entry.id)}</div>
      </li>
    `).join('');
    get('day-count').textContent = entries.length ? `${entries.length} 項行程` : '';
    get('empty-day').hidden = entries.length !== 0;
  }

  function renderCards() {
    const hidden = new Set(trip.data.hiddenCardIds);
    const visible = [...cards].filter(([id]) => !hidden.has(id));
    get('card-list').innerHTML = visible.map(([id, card]) => `
      <li class="travel-card travel-activity-body">${cardMarkup(card, id)}</li>
    `).join('');
    get('empty-cards').hidden = visible.length !== 0;
  }

  function facts(entries) {
    const rows = entries.flatMap(([label, value]) => {
      const text = Array.isArray(value) ? value.filter(item => item.trim()).join('、') : value;
      return text == null || text === '' ? [] : [
        `<div><dt>${label}</dt><dd>${escapeHtml(String(text))}</dd></div>`
      ];
    });
    return rows.length ? `<dl class="travel-facts">${rows.join('')}</dl>` : '';
  }

  function flightLeg(title, leg) {
    if (!leg) return '';
    const body = facts([
      ['日期', leg.date], ['航空公司', leg.airline], ['航班', leg.flightNo],
      ['出發機場', leg.depAirport], ['出發時間', leg.depTime],
      ['抵達機場', leg.arrAirport], ['抵達時間', leg.arrTime],
      ['票價', leg.ticketPrice], ['行李', leg.baggage], ['座位', leg.seat],
      ['各旅客行李', leg.baggageList], ['各旅客座位', leg.seatList]
    ]);
    return body ? `<div class="travel-info-leg"><h5>${title}</h5>${body}</div>` : '';
  }

  function renderTravelInfo() {
    const info = trip.data.travelInfo;
    const flight = info?.flight;
    const hotel = info?.hotel;
    const sharedMap = externalLink(info?.sharedMapUrl, '開啟共用地圖');
    const flightBody = flight ? `
      ${facts([['訂位代號', flight.bookingNo], ['總票價', flight.ticketTotal], ['旅客人數', flight.passengerCount]])}
      ${flightLeg('去程', flight.outbound)}
      ${flightLeg('回程', flight.inbound)}
    `.trim() : '';
    const hotelLinks = [externalLink(hotel?.mapsUrl, '開啟地圖'), externalLink(hotel?.officialUrl, '住宿官網')]
      .filter(Boolean).join('');
    const hotelBody = hotel ? `
      ${facts([
        ['名稱', hotel.name], ['鄰近車站', hotel.station], ['入住', hotel.checkIn], ['退房', hotel.checkOut],
        ['地址', hotel.address], ['電話', hotel.phone], ['訂房代號', hotel.bookingNo],
        ['住宿費用', hotel.price], ['備註', hotel.note]
      ])}
      ${hotelLinks ? `<p class="travel-links">${hotelLinks}</p>` : ''}
    `.trim() : '';
    get('info').innerHTML = [
      sharedMap && `<div class="travel-card travel-links">${sharedMap}</div>`,
      flightBody && `<div class="travel-card"><h4>機票</h4>${flightBody}</div>`,
      hotelBody && `<div class="travel-card"><h4>住宿</h4>${hotelBody}</div>`
    ].filter(Boolean).join('') || '<p class="travel-empty-day">匯出檔沒有附上機票或住宿資料。</p>';
  }

  function selectTab(tab) {
    page.querySelectorAll('[data-travel-tab]').forEach(button => {
      const active = button.dataset.travelTab === tab;
      button.classList.toggle('active', active);
      button.setAttribute('aria-pressed', String(active));
    });
    page.querySelectorAll('[data-travel-section]').forEach(section => {
      section.hidden = section.dataset.travelSection !== tab;
    });
  }

  async function selectTrip(id, notice = '', preferredDay = '') {
    const version = ++requestVersion;
    tripId = id;
    detail.hidden = true;
    renderTrips();
    if (!id) {
      setStatus(notice);
      return;
    }
    setStatus('正在載入旅程…');
    try {
      const result = await apiFetch(`/api/trips/${id}`);
      if (version !== requestVersion) return;
      trip = result;
      cards = new Map((trip.data.customCards || []).map(card => [card.id, card]));
      for (const [cardId, overrides] of Object.entries(trip.data.cardOverrides || {})) {
        cards.set(cardId, { ...cards.get(cardId), ...overrides });
      }
      day = preferredDay >= trip.start_date && preferredDay <= trip.end_date ? preferredDay : trip.start_date;
      get('trip-name').textContent = trip.name;
      get('date-range').textContent = dateRange(trip);
      dayInput.min = trip.start_date;
      dayInput.max = trip.end_date;
      selectTab('itinerary');
      renderDay();
      renderCards();
      renderTravelInfo();
      detail.hidden = false;
      setStatus(notice);
    } catch {
      if (version === requestVersion) setStatus('無法載入這趟旅程。', () => selectTrip(id, notice, preferredDay));
    }
  }

  async function loadTrips(preferredId, notice = '', preferredDay = '') {
    importButton.disabled = true;
    setStatus('正在載入旅程清單…');
    try {
      trips = await apiFetch('/api/trips');
      catalogLoaded = true;
      await selectTrip(preferredId ?? trips[0]?.id, notice, preferredDay);
    } catch {
      setStatus('無法載入旅程清單。', () => loadTrips(preferredId, notice, preferredDay));
    } finally {
      importButton.disabled = false;
    }
  }

  async function importFile() {
    const file = fileInput.files[0];
    fileInput.value = '';
    if (!file) return;
    if (file.size > 5 * 1024 * 1024) {
      setStatus('JSON 檔案須在 5 MB 以內。');
      return;
    }
    importButton.disabled = true;
    setStatus('正在匯入旅行資料…');
    try {
      const result = await apiFetch('/api/trips/import', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: file
      });
      const messages = { created: '已匯入旅程。', updated: '已更新這趟旅程。', unchanged: '這份旅程已匯入。' };
      await loadTrips(result.id, messages[result.result], result.id === tripId ? day : '');
    } catch (error) {
      setStatus(error.message || '匯入失敗，請確認檔案後再試一次。');
    } finally {
      importButton.disabled = false;
    }
  }

  function shiftDay(delta) {
    const date = new Date(`${day}T00:00:00Z`);
    date.setUTCDate(date.getUTCDate() + delta);
    day = date.toISOString().slice(0, 10);
    renderDay();
  }

  page.addEventListener('moduleopen', () => {
    if (!catalogLoaded && window.location.protocol !== 'file:') loadTrips();
  });
  importButton.addEventListener('click', () => fileInput.click());
  fileInput.addEventListener('change', importFile);
  get('retry').addEventListener('click', () => retryAction?.());
  tripList.addEventListener('click', event => {
    const button = event.target.closest('[data-trip-id]');
    if (button && Number(button.dataset.tripId) !== tripId) selectTrip(Number(button.dataset.tripId));
  });
  tripSelect.addEventListener('change', () => selectTrip(Number(tripSelect.value)));
  page.querySelector('.travel-tabs').addEventListener('click', event => {
    const button = event.target.closest('[data-travel-tab]');
    if (button) selectTab(button.dataset.travelTab);
  });
  dayInput.addEventListener('change', () => {
    if (dayInput.validity.valid) day = dayInput.value;
    renderDay();
  });
  get('prev-day').addEventListener('click', () => shiftDay(-1));
  get('next-day').addEventListener('click', () => shiftDay(1));
}
