/* ============================================================
   Project-Atlas Frontend — Backend API & SSE Client
   ============================================================ */

const ApiClient = {
  baseUrl: '/api',

  // Keys saved in this browser are sent only to our own server.
  keyHeaders() {
    const h = {};
    if (Keys.getGroq()) h['x-groq-key'] = Keys.getGroq();
    if (Keys.getGemini()) h['x-gemini-key'] = Keys.getGemini();
    if (Keys.getGitHub()) h['x-github-token'] = Keys.getGitHub();
    return h;
  },

  async request(endpoint, options = {}) {
    try {
      const res = await fetch(`${this.baseUrl}${endpoint}`, {
        ...options,
        headers: { 'Content-Type': 'application/json', ...this.keyHeaders() }
      });
      const data = await res.json();
      if (!res.ok || data.success === false) {
        throw new Error(data.error || `Request failed with status ${res.status}`);
      }
      return data;
    } catch (err) {
      console.error(`[ApiClient] Error on ${endpoint}:`, err);
      throw err;
    }
  },

  async getLibrary() {
    const data = await this.request('/library');
    return data.repos || [];
  },

  async syncRepo(owner, repo) {
    return this.request('/library/sync', {
      method: 'POST',
      body: JSON.stringify({ owner, repo })
    });
  },

  async deleteRepo(owner, repo) {
    return this.request(`/library/${owner}/${repo}`, { method: 'DELETE' });
  },

  async startAnalysis(owner, repo) {
    const data = await this.request('/analyze/start', {
      method: 'POST',
      body: JSON.stringify({ owner, repo })
    });
    return data.job;
  },

  async getJob(jobId) {
    const data = await this.request(`/jobs/${jobId}`);
    return data.job;
  },

  async getReport(owner, repo) {
    const data = await this.request(`/reports/${owner}/${repo}`);
    return data.report;
  },

  async getFiles(owner, repo) {
    return (await this.request(`/files/${owner}/${repo}`)).files || {};
  },

  async getDiagram(owner, repo) {
    return (await this.request(`/diagram/${owner}/${repo}`)).diagram;
  },

  async cancelJob(jobId) {
    return this.request(`/jobs/${jobId}/cancel`, { method: 'POST' });
  },

  async explainIssue(owner, repo, issue) {
    const data = await this.request('/issue/explain', {
      method: 'POST',
      body: JSON.stringify({ owner, repo, issue: this.trimItem(issue) })
    });
    return data.analysis;
  },

  // Send only what the server needs, not the whole GitHub object
  trimItem({ number, title, body, description, file, line }) {
    return { number, title, body: (body || '').slice(0, 6000), description, file, line };
  },

  async generateFixPlan(owner, repo, item) {
    const data = await this.request('/fix/plan', {
      method: 'POST',
      body: JSON.stringify({ owner, repo, item: this.trimItem(item) })
    });
    return data.plan;
  },

  async generatePR(owner, repo, fixPlan, item) {
    const data = await this.request('/pr/generate', {
      method: 'POST',
      body: JSON.stringify({ owner, repo, fixPlan, item: this.trimItem(item) })
    });
    return data.draft;
  },

  /** Follow a job. onUpdate gets the current state; onEnd runs once, however it ends. */
  subscribeToJob(jobId, onUpdate, onEnd) {
    const source = new EventSource(`${this.baseUrl}/jobs/stream/${jobId}`);
    let ended = false;
    let failures = 0;
    const end = (state) => {
      if (ended) return;
      ended = true;
      source.close();
      onEnd(state);
    };
    source.onmessage = (event) => {
      failures = 0;
      const data = JSON.parse(event.data);
      const state = data.type === 'init' ? { ...data.job, replay: true } : data;
      onUpdate(state);
      if (['completed', 'failed', 'cancelled'].includes(state.status)) end(state);
    };
    // The browser reconnects by itself; give up after a few failures in a row
    source.onerror = () => {
      if (++failures >= 5) end({ status: 'failed', error: 'Lost connection to the server.' });
    };
    return () => { ended = true; source.close(); };
  },

  subscribeToIssues(owner, repo, onPage = () => {}, onInit = () => {}) {
    const evtSource = new EventSource(`${this.baseUrl}/issues/stream/${owner}/${repo}`);

    evtSource.onmessage = (event) => {
      try {
        const data = JSON.parse(event.data);
        if (data.type === 'init') {
          onInit(data);
        } else if (data.type === 'page') {
          onPage(data);
          if (data.done) {
            evtSource.close();
          }
        }
      } catch (err) {
        console.error('[ApiClient] Error parsing issue SSE message:', err);
      }
    };

    evtSource.onerror = (err) => {
      console.warn('[ApiClient] Issue SSE connection closed:', err);
      evtSource.close();
    };

    return () => evtSource.close();
  }
};

window.ApiClient = ApiClient;
