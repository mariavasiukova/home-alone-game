const api = {
    baseUrl: '/api',

    saveTokens(access, refresh) {
        localStorage.setItem('accessToken', access);
        localStorage.setItem('refreshToken', refresh);
    },
    clearTokens() {
        localStorage.removeItem('accessToken');
        localStorage.removeItem('refreshToken');
    },

    async request(path, { method = 'GET', body, auth = false, retried = false } = {}) {
        const headers = { 'Content-Type': 'application/json' };
        if (auth) headers['Authorization'] = 'Bearer ' + localStorage.getItem('accessToken');

        const res = await fetch(this.baseUrl + path, {
            method,
            headers,
            body: body ? JSON.stringify(body) : undefined,
        });

        // Access истёк: пробуем обновить и повторить запрос один раз
        if (res.status === 401 && auth && !retried) {
            const refreshed = await this.refresh();
            if (refreshed) {
                return this.request(path, { method, body, auth: true, retried: true });
            }
            this.clearTokens();
            showScreen('auth');
            throw new Error('Сессия истекла, войдите заново');
        }

        const data = await res.json().catch(() => ({}));
        if (!res.ok) throw new Error(data.error || 'Ошибка ' + res.status);
        return data;
    },

    async refresh() {
        const refreshToken = localStorage.getItem('refreshToken');
        if (!refreshToken) return false;
        try {
            const res = await fetch(this.baseUrl + '/auth/refresh', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ refreshToken }),
            });
            if (!res.ok) return false;
            const data = await res.json();
            this.saveTokens(data.accessToken, data.refreshToken);
            return true;
        } catch {
            return false;
        }
    },
};
