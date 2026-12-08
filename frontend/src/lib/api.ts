/** AudioBridge FastAPI client. Real backend only; no local credential mock. */
export const API_BASE_URL = (import.meta.env.VITE_API_URL || 'http://localhost:8000').replace(/\/$/, '');
const TOKENS_KEY = 'audiobridge-jwt-session';
const USER_KEY = 'audiobridge-user-session';
export type Language = 'uk' | 'en';
export type ExportFormat = 'srt' | 'vtt' | 'txt';
export interface User { id: number; name: string; email: string; is_verified: boolean; storage_used_bytes: number; created_at: string; }
interface Tokens { access_token: string; refresh_token: string; token_type: string; }
export type ProjectStatus = 'uploaded' | 'processing' | 'ready' | 'error' | 'cancelled';
export interface Project { id: number; user_id: number; title: string; file_format: 'mp4'|'mp3'|'wav'; media_type: 'video'|'audio'; file_size_bytes: number; duration_seconds: number; sample_rate: number|null; has_audio_track: boolean; source_language: Language; status: ProjectStatus; processing_step: string|null; ai_summary: string|null; created_at: string; updated_at: string; }
export interface ProjectList { items: Project[]; total: number; limit: number; offset: number; }
export interface SubtitleSegment { id: number; version_id: number; position: number; start_time_ms: number; end_time_ms: number; text: string; }
export interface SubtitleVersion { id: number; project_id: number; language: Language; is_original: boolean; is_ai_improved: boolean; created_at: string; updated_at: string; }
export interface SubtitleDetail extends SubtitleVersion { segments: SubtitleSegment[]; }
export type SegmentInput = Pick<SubtitleSegment, 'start_time_ms'|'end_time_ms'|'text'>;

function safeGet<T>(key: string): T | null {
  try { const raw = sessionStorage.getItem(key); return raw ? JSON.parse(raw) as T : null; } catch { return null; }
}
export function getTokens(): Tokens | null { return safeGet<Tokens>(TOKENS_KEY); }
export function getCurrentUser(): User | null { return safeGet<User>(USER_KEY); }
function notifyAuth() { window.dispatchEvent(new Event('audiobridge-auth-change')); }
function saveTokens(tokens: Tokens) { sessionStorage.setItem(TOKENS_KEY, JSON.stringify(tokens)); notifyAuth(); }
export function signOut() { sessionStorage.removeItem(TOKENS_KEY); sessionStorage.removeItem(USER_KEY); notifyAuth(); }
function saveUser(user: User) { sessionStorage.setItem(USER_KEY, JSON.stringify(user)); notifyAuth(); }
export function hasSession(): boolean { return Boolean(getTokens()?.access_token); }

function asErrorMessage(detail: unknown, fallback: string): string {
  if (typeof detail === 'string') return detail;
  if (Array.isArray(detail)) return detail.map(item => {
    if (item && typeof item === 'object' && 'msg' in item) return String(item.msg);
    return String(item);
  }).join('; ');
  if (detail && typeof detail === 'object' && 'message' in detail) return String(detail.message);
  return fallback;
}
export class ApiError extends Error { constructor(message: string, public status: number) { super(message); this.name = 'ApiError'; } }
async function responseError(response: Response): Promise<ApiError> {
  let detail: unknown;
  try { const body: unknown = await response.json(); if (body && typeof body === 'object') detail = 'detail' in body ? body.detail : body; } catch { /* unexpected response */ }
  const fallback = response.status === 401 ? 'Сесія завершилася або дані входу неправильні.' : response.status === 429 ? 'Забагато запитів. Спробуйте трохи пізніше.' : `Помилка сервера (${response.status}).`;
  return new ApiError(asErrorMessage(detail, fallback), response.status);
}
let renewing: Promise<boolean> | null = null;
async function refreshAccess(): Promise<boolean> {
  const refreshToken = getTokens()?.refresh_token;
  if (!refreshToken) return false;
  if (!renewing) {
    renewing = (async () => {
      try {
        const response = await fetch(`${API_BASE_URL}/auth/refresh`, { method:'POST', headers:{'Content-Type':'application/json'}, body:JSON.stringify({ refresh_token: refreshToken }) });
        if (!response.ok) throw await responseError(response);
        const tokens = await response.json() as Tokens;
        saveTokens(tokens);
        return true;
      } catch { signOut(); return false; }
    })().finally(() => { renewing = null; });
  }
  return renewing;
}
async function fetchApi(path: string, init: RequestInit = {}, needsAuth = true, canRetry = true): Promise<Response> {
  const headers = new Headers(init.headers);
  if (init.body && !(init.body instanceof FormData) && !headers.has('Content-Type')) headers.set('Content-Type','application/json');
  const access = getTokens()?.access_token;
  if (needsAuth && access) headers.set('Authorization',`Bearer ${access}`);
  let response: Response;
  try { response = await fetch(`${API_BASE_URL}${path}`, {...init, headers}); }
  catch { throw new ApiError(`Не вдалося підключитися до бекенду (${API_BASE_URL}). Перевірте Docker Compose та /health.`, 0); }
  if (response.status === 401 && needsAuth && canRetry && await refreshAccess()) return fetchApi(path, init, needsAuth, false);
  if (!response.ok) throw await responseError(response);
  return response;
}
async function json<T>(path: string, init: RequestInit = {}, needsAuth = true): Promise<T> {
  const response = await fetchApi(path, init, needsAuth);
  if (response.status === 204) return undefined as T;
  return response.json() as Promise<T>;
}
function post<T>(path: string, body: unknown, needsAuth = true): Promise<T> {
  return json<T>(path, { method:'POST', body:JSON.stringify(body) }, needsAuth);
}
export const api = {
  health: () => json<{ status:string }>('/health', {}, false),
  register: (name:string,email:string,password:string) => post<User>('/auth/register', {name,email,password}, false),
  verifyEmail: (email:string,code:string) => post<User>('/auth/verify-email',{email,code}, false),
  resendCode: (email:string,purpose:'registration'|'password_reset'='registration') => post<{message:string}>('/auth/resend-code',{email,purpose}, false),
  forgotPassword: (email:string) => post<{message:string}>('/auth/forgot-password',{email}, false),
  resetPassword: (email:string,code:string,new_password:string) => post<{message:string}>('/auth/reset-password',{email,code,new_password}, false),
  login: async (email:string,password:string) => {
    const tokens = await post<Tokens>('/auth/login',{email,password}, false);
    saveTokens(tokens);
    try { const user = await json<User>('/auth/me'); saveUser(user); return user; }
    catch (error) { signOut(); throw error; }
  },
  me: async () => { const user = await json<User>('/auth/me'); saveUser(user); return user; },
  projects: (limit=100,offset=0) => json<ProjectList>(`/projects?limit=${limit}&offset=${offset}`),
  project: (id:number) => json<Project>(`/projects/${id}`),
  deleteProject: (id:number) => json<void>(`/projects/${id}`,{method:'DELETE'}),
  updateProject: (id:number, data:{title?:string; source_language?:Language}) => json<Project>(`/projects/${id}`,{method:'PATCH', body:JSON.stringify(data)}),
  upload: (file:File,sourceLanguage:Language,title?:string) => { const form = new FormData(); form.append('file', file); form.append('source_language',sourceLanguage); if (title?.trim()) form.append('title',title.trim()); return json<Project>('/projects/upload',{method:'POST',body:form}); },
  generate: (id:number,language?:Language) => post<Project>(`/projects/${id}/subtitles/generate`,language ? {language} : {}),
  cancelGeneration: (id:number) => post<Project>(`/projects/${id}/subtitles/cancel`,{}),
  versions: (id:number) => json<SubtitleVersion[]>(`/projects/${id}/subtitles/versions`),
  version: (id:number,versionId:number) => json<SubtitleDetail>(`/projects/${id}/subtitles/versions/${versionId}`),
  improve: (id:number,versionId:number) => post<SubtitleDetail>(`/projects/${id}/subtitles/versions/${versionId}/improve`,{}),
  translate: (id:number,target_lang:Language) => post<SubtitleDetail>(`/projects/${id}/subtitles/translate`,{target_lang}),
  saveSegments: (id:number,versionId:number,segments:SegmentInput[]) => json<SubtitleDetail>(`/projects/${id}/subtitles/versions/${versionId}/segments`,{method:'PUT',body:JSON.stringify({segments})}),
  download: async (id:number,versionId:number,format:ExportFormat,title:string,lang:Language) => {
    const response = await fetchApi(`/projects/${id}/subtitles/versions/${versionId}/export?format=${format}`);
    const blob = await response.blob();
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url; link.download = `${title.replace(/[\\/:*?"<>|]/g,'_')}.${lang}.${format}`;
    document.body.appendChild(link); link.click(); link.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 5000);
  },
  // Server explicitly supports access_token for native video/audio tags (no Authorization header).
  // Only use on localhost / trusted HTTPS; URL query tokens may appear in access logs.
  mediaUrl: (id:number) => {
    const access = getTokens()?.access_token;
    return `${API_BASE_URL}/projects/${id}/stream${access ? `?access_token=${encodeURIComponent(access)}` : ''}`;
  },
};

/** XHR, unlike fetch, reports real browser-to-server upload progress and can be aborted. */
export interface UploadTask { promise: Promise<Project>; cancel: () => void; }
export function uploadProjectWithProgress(
  file: File,
  sourceLanguage: Language,
  title: string,
  onProgress: (percent: number) => void,
): UploadTask {
  const form = new FormData();
  form.append('file', file);
  form.append('source_language', sourceLanguage);
  if (title.trim()) form.append('title', title.trim());
  let xhr: XMLHttpRequest | null = null;
  let cancelled = false;
  let settled = false;
  const promise = new Promise<Project>((resolve, reject) => {
    const fail = (error: ApiError) => { if (!settled) { settled = true; reject(error); } };
    const succeed = (project: Project) => { if (!settled) { settled = true; resolve(project); } };
    const send = (retried = false) => {
      if (cancelled) { fail(new ApiError('Завантаження скасовано.', 499)); return; }
      const access = getTokens()?.access_token;
      if (!access) { fail(new ApiError('Потрібно повторно увійти в акаунт.', 401)); return; }
      const request = new XMLHttpRequest();
      xhr = request;
      request.open('POST', `${API_BASE_URL}/projects/upload`);
      request.setRequestHeader('Authorization', `Bearer ${access}`);
      request.responseType = 'text';
      request.timeout = 10 * 60 * 1000;
      request.upload.onprogress = e => { if (e.lengthComputable && !cancelled) onProgress(Math.min(100, Math.round(e.loaded / e.total * 100))); };
      request.onabort = () => fail(new ApiError('Завантаження скасовано.', 499));
      request.onerror = () => fail(new ApiError(`Не вдалося зв’язатися з API (${API_BASE_URL}). Перевірте Docker.`, 0));
      request.ontimeout = () => fail(new ApiError('Сервер не відповів вчасно. Перевірте стан проєкту в кабінеті перед повтором.', 408));
      request.onload = async () => {
        if (cancelled) { fail(new ApiError('Завантаження скасовано.', 499)); return; }
        if (request.status === 401 && !retried) {
          if (await refreshAccess()) { send(true); return; }
        }
        if (request.status >= 200 && request.status < 300) {
          try { succeed(JSON.parse(request.responseText) as Project); }
          catch { fail(new ApiError('Сервер повернув некоректні дані проєкту.', 502)); }
          return;
        }
        try {
          const body = JSON.parse(request.responseText) as {detail?: unknown};
          fail(new ApiError(asErrorMessage(body.detail ?? body, `Помилка завантаження (${request.status}).`), request.status));
        } catch { fail(new ApiError(`Помилка завантаження (${request.status}).`, request.status)); }
      };
      request.send(form);
    };
    send();
  });
  return { promise, cancel: () => { cancelled = true; if (xhr && xhr.readyState !== XMLHttpRequest.DONE) xhr.abort(); } };
}
