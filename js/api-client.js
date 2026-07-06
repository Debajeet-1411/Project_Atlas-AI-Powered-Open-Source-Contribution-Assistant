/* ============================================================
   OSS-Guru Frontend — Backend API & SSE Client
   ============================================================ */

const ApiClient = {
  baseUrl: '/api',

  async request(endpoint, options = {}) {
    try {
      const res = await fetch(`${this.baseUrl}${endpoint}`, {
        headers: { 'Content-Type': 'application/json', ...(options.headers || {}) },
        ...options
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

  async syncRepo(owner, repo, url) {
    return this.request('/library/sync', {
      method: 'POST',
      body: JSON.stringify({ owner, repo, url })
    });
  },

  async deleteRepo(owner, repo) {
    return this.request(`/library/${owner}/${repo}`, { method: 'DELETE' });
  },

  async startAnalysis(owner, repo, url) {
    const data = await this.request('/analyze/start', {
      method: 'POST',
      body: JSON.stringify({ owner, repo, url })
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

  async getGraph(owner, repo) {
    const data = await this.request(`/graph/${owner}/${repo}`);
    return data.graph;
  },

  async generateFixPlan(owner, repo, item) {
    const data = await this.request('/fix/plan', {
      method: 'POST',
      body: JSON.stringify({ owner, repo, item })
    });
    return data.plan;
  },

  async generatePR(owner, repo, fixPlan, item) {
    const data = await this.request('/pr/generate', {
      method: 'POST',
      body: JSON.stringify({ owner, repo, fixPlan, item })
    });
    return data.prDraft;
  },

  subscribeToJob(jobId, onLog = () => {}, onInit = () => {}, onComplete = () => {}) {
    const evtSource = new EventSource(`${this.baseUrl}/jobs/stream/${jobId}`);

    evtSource.onmessage = (event) => {
      try {
        const data = JSON.parse(event.data);
        if (data.type === 'init') {
          onInit(data.job);
        } else if (data.type === 'log') {
          onLog(data);
          if (data.status === 'completed' || data.status === 'failed' || data.status === 'cancelled') {
            evtSource.close();
            onComplete(data);
          }
        }
      } catch (err) {
        console.error('[ApiClient] Error parsing job SSE message:', err);
      }
    };

    evtSource.onerror = (err) => {
      console.warn('[ApiClient] SSE connection closed or errored:', err);
      evtSource.close();
    };

    return () => evtSource.close();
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
