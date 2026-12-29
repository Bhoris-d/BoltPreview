// Simulador do WebView2Loader.dll: mesmas interfaces, registra tudo em C:\mock.txt
#include <windows.h>
#include <objidl.h>
#include <stdio.h>
#include <string>
struct Obj { void** vt; const char* n; }; typedef HRESULT(WINAPI* Fn)(); typedef HRESULT(WINAPI* Inv)(void*, void*, void*);
static void L(const char* f, ...) { FILE* o = fopen("C:\\mock.txt", "a"); va_list a; va_start(a, f); vfprintf(o, f, a); va_end(a); fputc('\n', o); fclose(o); }
static std::string N(LPCWSTR w) { char b[4096] = ""; WideCharToMultiByte(CP_UTF8, 0, w, -1, b, 4096, 0, 0); return b; }
static HRESULT WINAPI bad(Obj* o) { L("!! chamada inesperada em %s", o->n); return E_NOTIMPL; } static HRESULT WINAPI ok() { return S_OK; } static ULONG WINAPI ref() { return 1; }
static HRESULT WINAPI qi(Obj* o, REFIID, void** p) { *p = o; return S_OK; }
static Obj* mk(const char* n) { auto* o = new Obj; o->vt = new void*[90]; o->n = n; for (int i = 0; i < 90; i++) o->vt[i] = (void*)bad; o->vt[0] = (void*)qi; o->vt[1] = o->vt[2] = (void*)ref; return o; }
static Obj *E, *C, *W, *S; static IUnknown *hMsg, *hRes, *hNav; static HWND H; static LPWSTR dupw(LPCWSTR s) { auto p = (LPWSTR)CoTaskMemAlloc((wcslen(s) + 1) * 2); wcscpy(p, s); return p; }
static void call(IUnknown* h, void* a, void* b) { ((Inv)(*(void***)h)[3])(h, a, b); }
struct Msg : Obj { std::wstring s; }; static HRESULT WINAPI msgStr(Msg* m, LPWSTR* p) { *p = dupw(m->s.c_str()); return S_OK; }
static void toHost(std::wstring s) { auto* o = mk("msg"); Msg m; m.vt = o->vt; m.n = "msg"; m.s = s; m.vt[5] = (void*)msgStr; call(hMsg, W, &m); }
struct Rq : Obj { std::wstring uri, range; }; static HRESULT WINAPI rqGet(Rq* a, void** p) { *p = a; return S_OK; } 
static HRESULT WINAPI rqUri(Rq* a, LPWSTR* p) { *p = dupw(a->uri.c_str()); return S_OK; } static HRESULT WINAPI hdHas(Rq* a, LPCWSTR, BOOL* b) { *b = !a->range.empty(); return S_OK; } static HRESULT WINAPI hdGet(Rq* a, LPCWSTR, LPWSTR* p) { *p = dupw(a->range.c_str()); return S_OK; }
struct Args : Obj { Rq *rq, *hd; }; static HRESULT WINAPI aReq(Args* a, void** p) { *p = a->rq; return S_OK; } static HRESULT WINAPI aDef(Args*, void** p) { auto* d = mk("deferral"); d->vt[3] = (void*)ok; *p = d; return S_OK; } static HRESULT WINAPI rHd(Rq* a, void** p) { auto* h = new Rq(*a); h->vt = mk("hdr")->vt; h->vt[3] = (void*)hdGet; h->vt[5] = (void*)hdHas; *p = h; return S_OK; }
static void request(std::wstring u, std::wstring range) { auto* r = new Rq; r->vt = mk("req")->vt; r->n = "req"; r->uri = u; r->range = range; r->vt[3] = (void*)rqUri; r->vt[9] = (void*)rHd; auto* a = new Args; a->vt = mk("args")->vt; a->n = "args"; a->rq = r; a->vt[3] = (void*)aReq; a->vt[5] = (void*)ok; a->vt[6] = (void*)aDef; call(hRes, W, a); }
static HRESULT WINAPI wRes(Obj*, IStream* s, int st, LPCWSTR, LPCWSTR h, void** out) { STATSTG t{}; if (s) s->Stat(&t, STATFLAG_NONAME); std::string x = N(h); for (auto& c : x) if (c == '\r' || c == '\n') c = ' '; L("resposta %d %lld bytes [%s]", st, (long long)t.cbSize.QuadPart, x.c_str()); auto* r = mk("response"); *out = r; return S_OK; }
static HRESULT WINAPI wSet(Obj*, void** p) { *p = S; return S_OK; }
#define ADD(n, v) static HRESULT WINAPI n(Obj*, IUnknown* h, INT64* t) { v = h; h->AddRef(); *t = 1; return S_OK; }
ADD(aMsg, hMsg) ADD(aRes, hRes) ADD(aNav, hNav)
static HRESULT WINAPI aAny(Obj*, IUnknown*, INT64* t) { *t = 1; return S_OK; }
static HRESULT WINAPI filt(Obj*, LPCWSTR u, int c) { L("filtro %s %d", N(u).c_str(), c); return S_OK; }
static VOID CALLBACK later(HWND, UINT, UINT_PTR id, DWORD) { KillTimer(0, id); toHost(L"ready"); }
static HRESULT WINAPI nav(Obj*, LPCWSTR u) { L("navegar %s", N(u).c_str()); request(u, L""); request(L"http://boltpreview.localhost/pdf.worker.js", L""); request(L"http://boltpreview.localhost/nada.js", L""); SetTimer(0, 0, 300, later); return S_OK; }
static HRESULT WINAPI json(Obj*, LPCWSTR j) { RECT r; GetWindowRect(H, &r); L("json %s", N(j).c_str()); std::wstring s = j; if (s.find(L"ping") != s.npos && GetFileAttributesA("C:\\congela") == INVALID_FILE_ATTRIBUTES) { toHost(L"pong"); return S_OK; } if (s.find(L"\"open\"") != s.npos) if (FILE* q = fopen("C:\\cmd.txt", "r")) { static char ln[400]; while (fgets(ln, 400, q)) { std::string t = ln; while (!t.empty() && t.back() < 32) t.pop_back(); std::wstring w(t.begin(), t.end()); if (w[0] == L'@') { L("pedido %s", t.c_str()); request(L"http://boltpreview.localhost/" + w.substr(1), L""); } else toHost(w); } fclose(q); return S_OK; } size_t p = s.find(L"\"id\":"); if (s.find(L"\"open\"") != s.npos) { int id = _wtoi(s.c_str() + p + 5); auto I = std::to_wstring(id); request(L"http://boltpreview.localhost/f/" + I + L"/a.tif", L"bytes=0-"); request(L"http://boltpreview.localhost/f/" + I + L"/a", L"bytes=10-19"); request(L"http://boltpreview.localhost/f/99/a", L""); request(L"http://boltpreview.localhost/i/" + I + L"/a", L""); toHost(L"size|" + I + (s.find(L"notas") != s.npos ? L"|800|600|texto" : L"|700|500|imagem")); GetWindowRect(H, &r); L("janela %ld,%ld %ldx%ld topo=%d", r.left, r.top, r.right - r.left, r.bottom - r.top, !!(GetWindowLong(H, GWL_EXSTYLE) & WS_EX_TOPMOST)); } return S_OK; }
static HRESULT WINAPI core(Obj*, void** p) { *p = W; return S_OK; } static HRESULT WINAPI bounds(Obj*, RECT r) { L("bounds %ldx%ld", r.right, r.bottom); return S_OK; } static HRESULT WINAPI bg(Obj*, UINT32 c) { L("fundo %08x", c); return S_OK; }
static HRESULT WINAPI mkCtl(Obj*, HWND h, IUnknown* d) { H = h; L("novo controller"); call(d, (void*)(INT_PTR)S_OK, C); return S_OK; }
extern "C" __declspec(dllexport) HRESULT WINAPI CreateCoreWebView2EnvironmentWithOptions(LPCWSTR, LPCWSTR data, IUnknown*, IUnknown* done) {
  L("== criar %s", N(data).c_str()); E = mk("env"); C = mk("controller"); W = mk("webview"); S = mk("settings"); E->vt[3] = (void*)mkCtl; E->vt[4] = (void*)wRes; for (int i : {10, 12, 14, 16, 18, 20}) S->vt[i] = (void*)ok;
  C->vt[4] = C->vt[12] = C->vt[23] = C->vt[24] = (void*)ok; C->vt[6] = (void*)bounds; C->vt[25] = (void*)core; C->vt[27] = (void*)bg;
  W->vt[3] = (void*)wSet; W->vt[5] = (void*)nav; W->vt[7] = (void*)aNav; W->vt[25] = W->vt[44] = (void*)aAny; W->vt[32] = (void*)json; W->vt[34] = (void*)aMsg; W->vt[55] = (void*)aRes; W->vt[57] = (void*)filt; call(done, (void*)(INT_PTR)S_OK, E); return S_OK; }
