/**
 * SEO Pilot - Topvisor API клиент
 *
 * ✨ v4.0 — Полностью переработан:
 *   - regions_indexes берутся ДИНАМИЧЕСКИ из проекта (не хардкод!)
 *   - positionsData фильтруется по конкретной дате
 *   - getProjectSummary() агрегирует ТОП-3/10/30 + среднюю позицию
 *   - getCheckHistory() возвращает список дат проверок
 */

const https = require('https');

class TopvisorAPI {
  constructor(userId, apiKey) {
    this.userId = userId;
    this.apiKey = apiKey;
    this.host = 'api.topvisor.com';
    this._projectsCache = null;
    this._projectsCacheTime = 0;
    this._userInfoCache = null;
    this._userInfoCacheTime = 0;
  }

  _request(operation, payload = {}) {
    return new Promise((resolve, reject) => {
      const path = `/v2/json/${operation.replace(/^\/|\/$/g, '')}/`;
      const body = JSON.stringify(payload);

      const options = {
        hostname: this.host,
        port: 443,
        path,
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'User-Id': String(this.userId),
          'Authorization': `bearer ${this.apiKey}`,
          'Content-Length': Buffer.byteLength(body),
        },
      };

      console.log(`[Topvisor] POST https://${this.host}${path}`);
      if (Object.keys(payload).length > 0) {
        console.log(`[Topvisor] Payload:`, JSON.stringify(payload).slice(0, 300));
      }

      const req = https.request(options, (res) => {
        let raw = '';
        res.on('data', chunk => raw += chunk);
        res.on('end', () => {
          if (res.statusCode !== 200 || (raw.includes('"errors"') && !raw.includes('"errors":[]'))) {
            console.log(`[Topvisor] Response ${res.statusCode}: ${raw.slice(0, 400)}`);
          }
          try {
            resolve({ status: res.statusCode, data: JSON.parse(raw), raw });
          } catch (e) {
            resolve({ status: res.statusCode, data: null, raw });
          }
        });
      });

      req.on('error', (err) => {
        console.error('[Topvisor] Request error:', err.message);
        reject(err);
      });

      req.setTimeout(20000, () => req.destroy(new Error('Request timeout')));
      req.write(body);
      req.end();
    });
  }

  _extractError(res) {
    if (!res) return 'Нет ответа от сервера';
    if (res.status === 401 || res.status === 403) return 'Неверный API ключ или User ID';
    if (res.data && Array.isArray(res.data.errors) && res.data.errors.length > 0) {
      return res.data.errors[0]?.string || 'Ошибка API';
    }
    if (res.status !== 200) return `HTTP ${res.status}: ${(res.raw || '').slice(0, 200)}`;
    return 'Неизвестная ошибка';
  }

  _extractDatesFromHeaders(headers) {
    if (!headers) return [];
    const dates = new Set();
    if (typeof headers === 'object' && !Array.isArray(headers)) {
      if (Array.isArray(headers.dates)) {
        headers.dates.forEach(d => {
          if (typeof d === 'string' && /^\d{4}-\d{2}-\d{2}/.test(d)) {
            dates.add(d.slice(0, 10));
          }
        });
      }
    }
    if (Array.isArray(headers)) {
      headers.forEach(h => {
        let d = typeof h === 'string' ? h : (h?.date || h?.checkDate || h?.day);
        if (typeof d === 'string' && /^\d{4}-\d{2}-\d{2}/.test(d)) {
          dates.add(d.slice(0, 10));
        }
      });
    }
    return Array.from(dates).sort().reverse();
  }

  // ============================================================
  // User Info / Balance
  // ============================================================
  async getUserInfo(useCache = false) {
    if (useCache && this._userInfoCache && Date.now() - this._userInfoCacheTime < 30000) {
      return { success: true, info: this._userInfoCache };
    }
    try {
      const res = await this._request('get/users_2');
      if (res.status === 401 || res.status === 403) return { success: false, error: 'Неверный API ключ или User ID' };
      if (res.status !== 200) return { success: false, error: this._extractError(res) };
      if (res.data?.errors?.length > 0) return { success: false, error: res.data.errors[0]?.string || 'Ошибка API' };

      let info = res.data?.result;
      if (Array.isArray(info)) info = info[0] || {};
      if (!info || typeof info !== 'object') info = res.data;

      this._userInfoCache = info;
      this._userInfoCacheTime = Date.now();
      return { success: true, info };
    } catch (err) {
      return { success: false, error: err.message };
    }
  }

  async getBalance() {
    const result = await this.getUserInfo();
    if (!result.success) return result;
    const info = result.info || {};
    const balance = parseFloat(info.balance) || 0;
    return { success: true, balance, info };
  }

  // ============================================================
  // Projects
  // ============================================================
  async getProjects(useCache = false) {
    if (useCache && this._projectsCache && Date.now() - this._projectsCacheTime < 300000) {
      return { success: true, projects: this._projectsCache };
    }
    try {
      const res = await this._request('get/projects_2/projects', {
        show_searchers_and_regions: 1,
      });
      if (res.status !== 200 || !res.data) return { success: false, error: this._extractError(res) };
      if (res.data.errors?.length > 0) return { success: false, error: res.data.errors[0]?.string };

      const projects = (res.data.result || []).map(p => {
        const allRegions = [];
        (p.searchers || []).forEach(s => {
          (s.regions || []).forEach(r => {
            if (r.index !== undefined && r.index !== null) {
              allRegions.push({
                index: typeof r.index === 'string' ? parseInt(r.index, 10) : r.index,
                name: r.name || `Регион ${r.index}`,
                searcher: s.name || `Поисковик ${s.key}`,
                searcherKey: s.key,
                lang: r.lang,
                device: r.device,
                enabled: r.enabled === 1,
                regionId: r.id,
              });
            }
          });
        });
        return {
          id: p.id,
          name: p.name || p.site || `Проект ${p.id}`,
          site: p.site,
          searchers: p.searchers || [],
          regions: allRegions,
          on: p.on === 1,
        };
      });

      this._projectsCache = projects;
      this._projectsCacheTime = Date.now();
      return { success: true, projects };
    } catch (err) {
      return { success: false, error: err.message };
    }
  }

  async getKeywords(projectId) {
    try {
      const res = await this._request('get/keywords_2/keywords', {
        project_id: projectId,
      });
      if (res.status !== 200 || !res.data) return { success: false, error: this._extractError(res) };
      if (res.data.errors?.length > 0) return { success: false, error: res.data.errors[0]?.string };
      return { success: true, keywords: (res.data.result || []).map(k => ({ id: k.id, name: k.name, group_id: k.group_id, target: k.target })) };
    } catch (err) {
      return { success: false, error: err.message };
    }
  }

  async getRegions(projectId) {
    try {
      const projectsResult = await this.getProjects(true);
      if (!projectsResult.success) return { success: false, error: projectsResult.error };
      const project = projectsResult.projects.find(p => p.id === Number(projectId) || p.id === projectId);
      if (!project) return { success: false, error: `Проект ${projectId} не найден` };
      if (!project.regions || project.regions.length === 0) return { success: false, error: 'У проекта нет настроенных регионов' };
      return { success: true, regions: project.regions };
    } catch (err) {
      return { success: false, error: err.message };
    }
  }

  async getCheckerPrice(projectId, options = {}) {
    try {
      const payload = { id: Number(projectId) };
      if (options.regionsIndexes && options.regionsIndexes.length > 0) {
        payload.regions_indexes = options.regionsIndexes;
      }
      const res = await this._request('get/positions_2/checker/price', payload);
      if (res.status !== 200 || !res.data) return { success: false, error: this._extractError(res) };
      if (res.data.errors?.length > 0) return { success: false, error: res.data.errors[0]?.string };

      const result = res.data.result;
      let price = 0;
      if (typeof result === 'number') price = result;
      else if (result && typeof result === 'object') {
        price = parseFloat(result.price) || parseFloat(result.summa) || parseFloat(result.cost) || 0;
      }
      return { success: true, price, details: result };
    } catch (err) {
      return { success: false, error: err.message };
    }
  }

  // ============================================================
  // History — список дат проверок
  // ============================================================
  async getCheckHistory(projectId, options = {}) {
    try {
      const daysBack = options.daysBack || 60;
      const today = new Date();
      const dateTo = today.toISOString().slice(0, 10);
      const fromDate = new Date(today.getTime() - daysBack * 86400000);
      const dateFrom = fromDate.toISOString().slice(0, 10);

      let regionsIndexes = options.regionsIndexes;
      if (!regionsIndexes || regionsIndexes.length === 0) {
        const regionsResult = await this.getRegions(projectId);
        if (!regionsResult.success) return { success: false, error: regionsResult.error };
        const enabled = regionsResult.regions.filter(r => r.enabled);
        regionsIndexes = (enabled.length > 0 ? enabled : regionsResult.regions).map(r => r.index);
      }

      const res = await this._request('get/positions_2/history', {
        project_id: projectId,
        regions_indexes: regionsIndexes,
        date1: dateFrom,
        date2: dateTo,
        show_headers: 1,
        show_visitors: 0,
        show_top_by_depth: 100,
      });

      if (res.status !== 200 || !res.data) return { success: false, error: this._extractError(res) };
      if (res.data.errors?.length > 0) return { success: false, error: res.data.errors[0]?.string };

      const result = res.data.result || {};
      const datesList = this._extractDatesFromHeaders(result.headers || {});
      console.log(`[Topvisor] History: ${datesList.length} dates found: ${datesList.join(', ')}`);

      return { success: true, dateFrom, dateTo, dates: datesList.map(date => ({ date, meta: {} })) };
    } catch (err) {
      return { success: false, error: err.message };
    }
  }

  // ============================================================
  // Positions — получение + фильтрация по дате
  // ============================================================
  async getPositions(projectId, options = {}) {
    try {
      let regionsIndexes = options.regionsIndexes;
      if (!regionsIndexes || regionsIndexes.length === 0) {
        const regionsResult = await this.getRegions(projectId);
        if (!regionsResult.success) return { success: false, error: regionsResult.error };
        const enabled = regionsResult.regions.filter(r => r.enabled);
        regionsIndexes = (enabled.length > 0 ? enabled : regionsResult.regions).map(r => r.index);
      }

      if (options.date) {
        return await this._fetchPositionsForDate(projectId, regionsIndexes, options.date, options.date, options.date);
      }

      const today = new Date();
      const dateTo = today.toISOString().slice(0, 10);
      const fromDate = new Date(today.getTime() - 60 * 86400000);
      const dateFrom = fromDate.toISOString().slice(0, 10);

      const result = await this._fetchPositionsForDate(projectId, regionsIndexes, dateFrom, dateTo);
      if (!result.success) return result;

      const datesList = this._extractDatesFromHeaders(result.headers);
      if (datesList.length > 0) {
        result.date = datesList[0];
        result.availableDates = datesList;
        result.keywords = this._filterKeywordsByDate(result.keywords, result.date);
      }

      return result;
    } catch (err) {
      return { success: false, error: err.message };
    }
  }

  _filterKeywordsByDate(keywords, targetDate) {
    if (!keywords || !Array.isArray(keywords) || !targetDate) return keywords;
    return keywords.map(kw => {
      const positions = kw.positionsData || {};
      const filtered = {};
      Object.entries(positions).forEach(([key, value]) => {
        if (key.startsWith(targetDate)) {
          const parts = key.split(':');
          const regionIndex = parts[parts.length - 1];
          filtered[regionIndex] = value;
        }
      });
      return { ...kw, positionsData: filtered };
    });
  }

  async _fetchPositionsForDate(projectId, regionsIndexes, dateFrom, dateTo, filterDate) {
    const res = await this._request('get/positions_2/history', {
      project_id: projectId,
      regions_indexes: regionsIndexes,
      date1: dateFrom,
      date2: dateTo,
      show_headers: 1,
      show_visitors: 0,
      show_top_by_depth: 100,
    });

    if (res.status !== 200 || !res.data) return { success: false, error: this._extractError(res) };
    if (res.data.errors?.length > 0) return { success: false, error: res.data.errors[0]?.string };

    const result = res.data.result || {};
    let keywords = result.keywords || [];
    if (filterDate) keywords = this._filterKeywordsByDate(keywords, filterDate);

    return { success: true, date: filterDate || dateTo, dateFrom, dateTo, regionsIndexes, keywords, headers: result.headers || {} };
  }

  // ============================================================
  // Check positions on demand
  // ============================================================
  async checkPositionOnDemand(projectId, keywordIds, regionsIndexes) {
    try {
      if (!regionsIndexes || regionsIndexes.length === 0) {
        const regionsResult = await this.getRegions(projectId);
        if (!regionsResult.success) return { success: false, error: regionsResult.error };
        const enabled = regionsResult.regions.filter(r => r.enabled);
        regionsIndexes = (enabled.length > 0 ? enabled : regionsResult.regions).map(r => r.index);
      }

      const res = await this._request('edit/positions_2/checker/go', {
        id: Number(projectId),
        regions_indexes: regionsIndexes,
      });

      if (res.status !== 200 || !res.data) return { success: false, error: this._extractError(res) };
      if (res.data.errors?.length > 0) return { success: false, error: res.data.errors[0]?.string };

      return { success: true, checkId: res.data.result?.check_id || null, result: res.data.result };
    } catch (err) {
      return { success: false, error: err.message };
    }
  }

  // ============================================================
  // Summary — агрегация
  // ============================================================
  async getProjectSummary(projectId, options = {}) {
    try {
      const [positionsResult, keywordsResult, regionsResult] = await Promise.all([
        this.getPositions(projectId, options),
        this.getKeywords(projectId),
        this.getRegions(projectId),
      ]);

      if (!positionsResult.success) return { success: false, error: positionsResult.error };

      const allPositions = [];
      let inTop3 = 0, inTop10 = 0, inTop30 = 0, notFound = 0;

      (positionsResult.keywords || []).forEach(kw => {
        const positions = kw.positionsData || {};
        Object.values(positions).forEach(posObj => {
          const p = (posObj && typeof posObj === 'object') ? posObj.position : posObj;
          const pos = parseInt(p, 10);
          if (pos && pos > 0) {
            allPositions.push(pos);
            if (pos <= 3) inTop3++;
            else if (pos <= 10) inTop10++;
            else if (pos <= 30) inTop30++;
          } else {
            notFound++;
          }
        });
      });

      const avgPosition = allPositions.length > 0
        ? Math.round(allPositions.reduce((s, p) => s + p, 0) / allPositions.length)
        : null;

      return {
        success: true,
        date: positionsResult.date,
        dateFrom: positionsResult.dateFrom,
        dateTo: positionsResult.dateTo,
        availableDates: positionsResult.availableDates || [],
        regions: regionsResult.success ? regionsResult.regions : [],
        totalKeywords: (keywordsResult.keywords || []).length,
        totalChecks: allPositions.length + notFound,
        inTop3, inTop10, inTop30, notFound, avgPosition,
        keywords: positionsResult.keywords,
        headers: positionsResult.headers,
      };
    } catch (err) {
      return { success: false, error: err.message };
    }
  }

  clearProjectsCache() { this._projectsCache = null; this._projectsCacheTime = 0; }
  clearUserInfoCache() { this._userInfoCache = null; this._userInfoCacheTime = 0; }
}

module.exports = { TopvisorAPI };
