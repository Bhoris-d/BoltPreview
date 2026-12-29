// BoltPreview: prévia de arquivos com a barra de espaço no Explorer do Windows.
#ifndef UNICODE
#define UNICODE
#define _UNICODE
#endif
#define NOMINMAX
#include <initguid.h>
#include <windows.h>
#include <windowsx.h>
#include <shellapi.h>
#include <shlobj.h>
#include <shlwapi.h>
#include <shobjidl.h>
#include <exdisp.h>
#include <servprov.h>
#include <wincodec.h>
#include <propvarutil.h>
#include <dwmapi.h>
#include <gdiplus.h>
#include <tlhelp32.h>
#include <wincrypt.h>
#include <psapi.h>
#include <algorithm>
#include <atomic>
#include <map>
#include <string>
#include <thread>
#include <vector>
#include "wv2.h"
#include "strings.h"
using std::wstring; using std::string; using std::vector;

static const GUID SID_TopBrowser = {0x4C96BE40,0x915C,0x11CF,{0x99,0xD3,0x00,0xAA,0x00,0x4A,0xE8,0x37}};
#define ORIGIN L"http://boltpreview.localhost/"
#define APPNAME L"BoltPreview"
enum { WM_SPACE = WM_APP + 1, WM_HIDE, WM_REFRESH, WM_TRAY, WM_REPLY, WM_RECYCLE };
enum { T_POLL = 1, T_SHOW, T_REFRESH, T_RECYCLE, T_PING, T_READY };
enum { M_ON = 100, M_AUTO, M_HELP, M_ABOUT, M_SIZES, M_PLUGINS, M_QUIT };

template <class T> struct Com {
  T* p = nullptr;
  Com() {}
  Com(const Com& o) : p(o.p) { if (p) p->AddRef(); }
  ~Com() { reset(); }
  Com& operator=(const Com& o) { if (o.p) o.p->AddRef(); reset(); p = o.p; return *this; }
  void reset() { if (p) { T* t = p; p = nullptr; t->Release(); } }
  T** operator&() { reset(); return &p; }
  T* operator->() const { return p; }
  operator T*() const { return p; }
};

HINSTANCE hInst; HWND wnd; UINT msgTaskbar;
Com<WvEnv> env; Com<WvController> ctl; Com<WebView> web;
bool pageReady = false, fullscreen = false, silent = false, welcomeOpen = false;
RECT restoreRc{};
std::atomic<bool> visible{false}, enabled{true};
std::atomic<DWORD> hookThread{0};
wstring pendingFile;
int opens = 0;                    // prévias desde a última reciclagem de memória
ULONGLONG pingAt = 0;             // 0 = página respondeu; senão, desde quando está muda
void restartSelf();
void recycle();                   // encerra o processo da prévia e abre outro limpo
void ping();

std::map<int, wstring> docs; int nextId = 1;   // id usado nas URLs -> caminho no disco
vector<wstring> items; int itemIdx = 0; wstring current; HWND srcWnd = nullptr;
Com<IFolderView2> folderView;
int wantW = 640, wantH = 420;                  // último tamanho pedido pela página (px CSS)

// ---------- utilidades ----------
wstring exePath() { wchar_t b[2048]; GetModuleFileNameW(0, b, 2048); return b; }
wstring exeDir() { wstring p = exePath(); return p.substr(0, p.find_last_of(L'\\')); }
string narrow(const wstring& s) { int n = WideCharToMultiByte(CP_UTF8, 0, s.data(), (int)s.size(), 0, 0, 0, 0); string r(n, 0); WideCharToMultiByte(CP_UTF8, 0, s.data(), (int)s.size(), &r[0], n, 0, 0); return r; }
wstring str(INT64 n) { return std::to_wstring(n); }
wstring jstr(const wstring& s) {
  wstring r = L"\"";
  for (wchar_t c : s) {
    if (c == L'"' || c == L'\\') { r += L'\\'; r += c; }
    else if (c < 32) { wchar_t b[8]; swprintf(b, 8, L"\\u%04x", c); r += b; }
    else r += c;
  }
  return r + L"\"";
}
wstring longPath(const wstring& p) {
  if (p.size() < 240 || p.rfind(L"\\\\?\\", 0) == 0) return p;
  if (p.rfind(L"\\\\", 0) == 0) return L"\\\\?\\UNC\\" + p.substr(2);
  return L"\\\\?\\" + p;
}
wstring cls(HWND h) { wchar_t b[128] = L""; GetClassNameW(h, b, 128); return b; }
void post(const wstring& json) { if (web) web->PostWebMessageAsJson(json.c_str()); }
bool dark() {
  DWORD v = 1, n = sizeof v;
  RegGetValueW(HKEY_CURRENT_USER, L"Software\\Microsoft\\Windows\\CurrentVersion\\Themes\\Personalize", L"AppsUseLightTheme", RRF_RT_REG_DWORD, 0, &v, &n);
  return v == 0;
}
const wchar_t* RUNKEY = L"Software\\Microsoft\\Windows\\CurrentVersion\\Run";
bool autostart() { return RegGetValueW(HKEY_CURRENT_USER, RUNKEY, APPNAME, RRF_RT_REG_SZ, 0, 0, 0) == ERROR_SUCCESS; }
void setAutostart(bool on) {
  if (on) { wstring v = L"\"" + exePath() + L"\" --silent"; RegSetKeyValueW(HKEY_CURRENT_USER, RUNKEY, APPNAME, REG_SZ, v.c_str(), (DWORD)(v.size() + 1) * 2); }
  else RegDeleteKeyValueW(HKEY_CURRENT_USER, RUNKEY, APPNAME);
}

// ---------- idioma ----------
const wchar_t* APPKEY = L"Software\\BoltPreview"; const int LANGN = sizeof LANG_IDS / sizeof *LANG_IDS; enum { M_LANG = 200 };   // 200 = automático, 201... = LANG_IDS
wstring langSet() { wchar_t v[8] = L""; DWORD n = sizeof v; if (RegGetValueW(HKEY_CURRENT_USER, APPKEY, L"Idioma", RRF_RT_REG_SZ, 0, v, &n) != ERROR_SUCCESS) return L"auto"; for (auto k : LANG_IDS) if (!lstrcmpW(k, v)) return v; return L"auto"; }
int langIndex() {
  wstring v = langSet(); if (v == L"auto") { wchar_t n[LOCALE_NAME_MAX_LENGTH] = L"en"; LCIDToLocaleName(MAKELCID(GetUserDefaultUILanguage(), SORT_DEFAULT), n, LOCALE_NAME_MAX_LENGTH, 0); v = wstring(n).substr(0, 2); }
  for (int i = 0; i < LANGN; i++) if (v == LANG_IDS[i]) return i; return 0;
}
void setLangKey(const wstring& v) { bool ok = false; for (auto k : LANG_IDS) ok |= v == k; if (ok) RegSetKeyValueW(HKEY_CURRENT_USER, APPKEY, L"Idioma", REG_SZ, v.c_str(), (DWORD)(v.size() + 1) * 2); else RegDeleteKeyValueW(HKEY_CURRENT_USER, APPKEY, L"Idioma"); }
const wchar_t* TR(Str k) { return STRS[langIndex()][k]; }

// ---------- tamanho preferido da janela, por tipo de arquivo ----------
const wchar_t* SIZEKEY = L"Software\\BoltPreview\\Tamanhos";
wstring sizeKind;                  // tipo do arquivo aberto (imagem, pdf, 3d...); vazio = não guarda
SIZE atGrab{};                     // tamanho (px CSS) quando a pessoa pegou a borda
bool savedSize(const wstring& k, int& w, int& h) {
  DWORD v = 0, n = sizeof v; if (k.empty() || RegGetValueW(HKEY_CURRENT_USER, SIZEKEY, k.c_str(), RRF_RT_REG_DWORD, 0, &v, &n) != ERROR_SUCCESS) return false;
  if (LOWORD(v) < 300 || HIWORD(v) < 180) return false; w = LOWORD(v); h = HIWORD(v); return true;
}
void saveSize(const wstring& k, SIZE s) { DWORD v = MAKELONG(s.cx, s.cy); if (!k.empty()) RegSetKeyValueW(HKEY_CURRENT_USER, SIZEKEY, k.c_str(), REG_DWORD, &v, sizeof v); }
SIZE cssSize() { RECT r; GetWindowRect(wnd, &r); double s = GetDpiForWindow(wnd) / 96.0; return {(LONG)((r.right - r.left) / s + .5), (LONG)((r.bottom - r.top) / s + .5)}; }

// ---------- plugins: %LOCALAPPDATA%\\BoltPreview\\Plugins\\<id> ----------
wstring pluginDir() { wchar_t ap[MAX_PATH]; SHGetFolderPathW(0, CSIDL_LOCAL_APPDATA, 0, 0, ap); return wstring(ap) + L"\\BoltPreview\\Plugins"; }
bool okId(const wstring& s) { if (s.size() < 2 || s.size() > 40 || s[0] == L'-') return false; for (wchar_t c : s) if (!((c >= L'a' && c <= L'z') || (c >= L'0' && c <= L'9') || c == L'-')) return false; return true; }
bool okFile(const wstring& s) {   // só nomes simples e tipos que não executam nada no Windows
  if (s.empty() || s.size() > 120) return false; int depth = 0; wchar_t prev = L'/';
  for (wchar_t c : s) { bool an = (c >= L'a' && c <= L'z') || (c >= L'A' && c <= L'Z') || (c >= L'0' && c <= L'9') || c == L'_' || c == L'-'; if (c == L'/' ? (prev == L'/' || ++depth > 4) : c == L'.' ? (prev == L'/' || prev == L'.') : !an) return false; prev = c; }
  const wchar_t* e = PathFindExtensionW(s.c_str()); for (const wchar_t* k : {L".js", L".json", L".wasm", L".txt", L".md", L".png", L".jpg", L".svg", L".bin", L".data", L".csv"}) if (!lstrcmpiW(e, k)) return true;
  return false;
}
void wipeDir(const wstring& dir) {   // apaga uma pasta de plugin (nunca segue atalhos para fora dela)
  WIN32_FIND_DATAW d; HANDLE h = FindFirstFileW((dir + L"\\*").c_str(), &d); if (h == INVALID_HANDLE_VALUE) return;
  do { wstring n = d.cFileName; if (n == L"." || n == L"..") continue; wstring p = dir + L"\\" + n; bool sub = d.dwFileAttributes & FILE_ATTRIBUTE_DIRECTORY; if (sub && !(d.dwFileAttributes & FILE_ATTRIBUTE_REPARSE_POINT)) wipeDir(p); else if (sub) RemoveDirectoryW(p.c_str()); else DeleteFileW(p.c_str()); } while (FindNextFileW(h, &d));
  FindClose(h); RemoveDirectoryW(dir.c_str());
}
wstring stageDir(const wstring& id) { return pluginDir() + L"\\_instalando_" + id; }
bool pluginOk = false;               // nenhum arquivo falhou na instalação em curso
void pluginBegin(const wstring& id) { wipeDir(stageDir(id)); pluginOk = SHCreateDirectoryExW(0, stageDir(id).c_str(), 0) == ERROR_SUCCESS; }
void pluginFile(const wstring& id, const wstring& name, const wstring& b64) {
  if (!pluginOk) return; if (!okFile(name)) { pluginOk = false; return; }
  wstring p = stageDir(id) + L"\\" + name; for (auto& c : p) if (c == L'/') c = L'\\'; SHCreateDirectoryExW(0, p.substr(0, p.find_last_of(L'\\')).c_str(), 0);
  DWORD n = 0, w = 0; vector<BYTE> b; if (!b64.empty()) { if (!CryptStringToBinaryW(b64.c_str(), (DWORD)b64.size(), CRYPT_STRING_BASE64, 0, &n, 0, 0)) { pluginOk = false; return; } b.resize(n); CryptStringToBinaryW(b64.c_str(), (DWORD)b64.size(), CRYPT_STRING_BASE64, b.data(), &n, 0, 0); }
  HANDLE f = CreateFileW(p.c_str(), FILE_APPEND_DATA, 0, 0, OPEN_ALWAYS, 0, 0); if (f == INVALID_HANDLE_VALUE) { pluginOk = false; return; } if (!WriteFile(f, b.data(), n, &w, 0) || w != n) pluginOk = false; CloseHandle(f);
}
bool pluginEnd(const wstring& id) {
  wstring from = stageDir(id), to = pluginDir() + L"\\" + id; pluginOk = pluginOk && PathFileExistsW((from + L"\\plugin.json").c_str()) && PathFileExistsW((from + L"\\main.js").c_str());
  if (pluginOk) { wipeDir(to); pluginOk = MoveFileW(from.c_str(), to.c_str()); } if (!pluginOk) wipeDir(from); bool r = pluginOk; pluginOk = false; return r;
}

// ---------- Explorer: foco e seleção ----------
bool isExplorer(HWND h) {
  wstring c = cls(h);
  return c == L"CabinetWClass" || c == L"ExploreWClass" || c == L"Progman" || c == L"WorkerW"
#ifdef TESTE_WINE
    || c == L"ExplorerWClass"
#endif
    ;
}
// Devolve a lista de arquivos (SHELLDLL_DefView) se o teclado está nela e não há campo de texto ativo.
HWND focusedFileList(HWND fg) {
  if (!fg || !isExplorer(fg)) return nullptr;
  GUITHREADINFO g{}; g.cbSize = sizeof g;
  if (!GetGUIThreadInfo(GetWindowThreadProcessId(fg, 0), &g) || !g.hwndFocus || g.hwndCaret) return nullptr;
  if (g.flags & (GUI_INMENUMODE | GUI_POPUPMENUMODE | GUI_SYSTEMMENUMODE)) return nullptr;
  if (cls(g.hwndFocus) == L"Edit") return nullptr;
  for (HWND h = g.hwndFocus; h && h != fg; h = GetAncestor(h, GA_PARENT))
    if (cls(h) == L"SHELLDLL_DefView") return h;
  return nullptr;
}
bool viewFrom(IDispatch* disp, HWND defview, Com<IFolderView2>& out) {
  Com<IServiceProvider> sp; Com<IShellBrowser> sb; Com<IShellView> sv;
  if (FAILED(disp->QueryInterface(IID_IServiceProvider, (void**)&sp))) return false;
  if (FAILED(sp->QueryService(SID_TopBrowser, IID_IShellBrowser, (void**)&sb))) return false;
  if (FAILED(sb->QueryActiveShellView(&sv)) || !sv) return false;
  HWND h = 0; sv->GetWindow(&h);
  if (h != defview) return false;   // no Windows 11 cada guia conta como janela: só serve a que tem o foco
  return SUCCEEDED(sv->QueryInterface(IID_IFolderView2, (void**)&out));
}
bool findView(HWND fg, HWND defview, Com<IFolderView2>& out) {
#ifdef TESTE_WINE
  return false;   // o Wine não publica as janelas do Explorer (e demora para responder)
#endif
  Com<IShellWindows> sw;
  if (FAILED(CoCreateInstance(CLSID_ShellWindows, 0, CLSCTX_ALL, IID_IShellWindows, (void**)&sw))) return false;
  wstring c = cls(fg);
  if (c == L"Progman" || c == L"WorkerW") {
    VARIANT loc, empty; VariantInit(&loc); VariantInit(&empty); loc.vt = VT_I4; loc.lVal = CSIDL_DESKTOP;
    long h = 0; Com<IDispatch> d;
    if (sw->FindWindowSW(&loc, &empty, SWC_DESKTOP, &h, SWFO_NEEDDISPATCH, &d) != S_OK || !d) return false;
    return viewFrom(d, defview, out);
  }
  long n = 0; sw->get_Count(&n);
  for (long i = 0; i < n; i++) {
    VARIANT v; VariantInit(&v); v.vt = VT_I4; v.lVal = i;
    Com<IDispatch> d; if (sw->Item(v, &d) != S_OK || !d) continue;
    Com<IWebBrowserApp> wb; SHANDLE_PTR h = 0;
    if (FAILED(d->QueryInterface(IID_IWebBrowserApp, (void**)&wb)) || FAILED(wb->get_HWND(&h)) || (HWND)h != fg) continue;
    if (viewFrom(d, defview, out)) return true;
  }
  return false;
}
vector<wstring> selection(IFolderView2* fv) {
  vector<wstring> r; Com<IShellItemArray> arr; DWORD n = 0;
  if (!fv || FAILED(fv->Items(SVGIO_SELECTION | SVGIO_FLAG_VIEWORDER, IID_IShellItemArray, (void**)&arr)) || !arr) return r;
  arr->GetCount(&n);
  for (DWORD i = 0; i < n && i < 500; i++) {
    Com<IShellItem> it; LPWSTR s = 0;
    if (SUCCEEDED(arr->GetItemAt(i, &it)) && SUCCEEDED(it->GetDisplayName(SIGDN_FILESYSPATH, &s))) { r.push_back(s); CoTaskMemFree(s); }
  }
  return r;
}

// ---------- atalho de teclado (thread própria, para nunca atrasar a digitação) ----------
DWORD lastTyped = 0; bool swallowUp = false;
bool held(int vk) { return GetAsyncKeyState(vk) & 0x8000; }
LRESULT CALLBACK keyHook(int code, WPARAM wp, LPARAM lp) {
  if (code != HC_ACTION || !enabled) return CallNextHookEx(0, code, wp, lp);
  auto* k = (KBDLLHOOKSTRUCT*)lp; bool down = wp == WM_KEYDOWN;
  if (k->vkCode == VK_SPACE) {
    if (wp == WM_KEYUP && swallowUp) { swallowUp = false; return 1; }
    if (down) {
      if (swallowUp) return 1;                                          // repetição com a tecla presa
      bool mods = held(VK_CONTROL) || held(VK_SHIFT) || held(VK_MENU) || held(VK_LWIN) || held(VK_RWIN);
      bool typing = lastTyped && k->time - lastTyped < 800;             // digitando um nome para localizar na lista
      HWND fg = GetForegroundWindow();
      if (!mods && !typing && focusedFileList(fg)) { PostMessageW(wnd, WM_SPACE, (WPARAM)fg, 0); swallowUp = true; return 1; }
      if (typing) lastTyped = k->time;
    }
  } else if (down) {
    bool alnum = (k->vkCode >= '0' && k->vkCode <= '9') || (k->vkCode >= 'A' && k->vkCode <= 'Z');
    lastTyped = alnum && !held(VK_CONTROL) && !held(VK_LWIN) ? k->time : 0;
    if (visible) {
      HWND fg = GetForegroundWindow();
      if (k->vkCode == VK_ESCAPE && focusedFileList(fg)) { PostMessageW(wnd, WM_HIDE, 0, 0); return 1; }
      PostMessageW(wnd, k->vkCode == VK_RETURN && focusedFileList(fg) ? WM_HIDE : WM_REFRESH, 0, 0);
    }
  }
  return CallNextHookEx(0, code, wp, lp);
}
void hookLoop() {
  hookThread = GetCurrentThreadId();
  SetThreadPriority(GetCurrentThread(), THREAD_PRIORITY_HIGHEST);
  HHOOK h = SetWindowsHookExW(WH_KEYBOARD_LL, keyHook, hInst, 0);
  MSG m; while (GetMessageW(&m, 0, 0, 0) > 0) {}
  UnhookWindowsHookEx(h);
}

// ---------- leitura de arquivos e imagens ----------
struct Reply { int status = 200; wstring type = L"application/octet-stream", extra; string body; Com<WvResArgs> args; Com<WvDeferral> def; };

// Lê e fecha na hora, sem travar o arquivo: dá para renomear ou apagar com a prévia aberta.
bool readRange(const wstring& path, INT64 from, INT64 len, string& out, INT64& total) {
  HANDLE f = CreateFileW(longPath(path).c_str(), GENERIC_READ, FILE_SHARE_READ | FILE_SHARE_WRITE | FILE_SHARE_DELETE, 0, OPEN_EXISTING, 0, 0);
  if (f == INVALID_HANDLE_VALUE) return false;
  LARGE_INTEGER sz; GetFileSizeEx(f, &sz); total = sz.QuadPart;
  if (len < 0 || from + len > total) len = std::max<INT64>(0, total - from);
  if (len > (INT64)1 << 30) { CloseHandle(f); return false; }
  LARGE_INTEGER pos; pos.QuadPart = from; SetFilePointerEx(f, pos, 0, FILE_BEGIN);
  out.resize((size_t)len); size_t got = 0; bool ok = true;
  while (got < (size_t)len) {
    DWORD n = 0;
    if (!ReadFile(f, &out[got], (DWORD)std::min<size_t>(len - got, 16 << 20), &n, 0)) { ok = false; break; }
    if (!n) break;
    got += n;
  }
  out.resize(got); CloseHandle(f); return ok;
}
string bmp(int w, int h, const BYTE* px) {  // BGRA de cima para baixo -> BMP V5 com transparência
  BITMAPFILEHEADER f{}; BITMAPV5HEADER v{}; DWORD n = (DWORD)w * h * 4;
  f.bfType = 0x4D42; f.bfOffBits = sizeof f + sizeof v; f.bfSize = f.bfOffBits + n;
  v.bV5Size = sizeof v; v.bV5Width = w; v.bV5Height = -h; v.bV5Planes = 1; v.bV5BitCount = 32; v.bV5Compression = BI_BITFIELDS; v.bV5SizeImage = n;
  v.bV5RedMask = 0xFF0000; v.bV5GreenMask = 0xFF00; v.bV5BlueMask = 0xFF; v.bV5AlphaMask = 0xFF000000; v.bV5CSType = 0x73524742; v.bV5Intent = 4;
  string s((char*)&f, sizeof f); s.append((char*)&v, sizeof v); s.append((const char*)px, n); return s;
}
bool metafile(const wstring& path, string& out) {   // EMF e WMF: desenho vetorial do Windows
  ULONG_PTR tk; Gdiplus::GdiplusStartupInput in; if (Gdiplus::GdiplusStartup(&tk, &in, 0) != Gdiplus::Ok) return false; bool ok = false;
  { Gdiplus::Image im(path.c_str());
    if (im.GetLastStatus() == Gdiplus::Ok && im.GetWidth() && im.GetHeight()) {
      double k = 2000.0 / std::max(im.GetWidth(), im.GetHeight()); int w = std::max(1, (int)(im.GetWidth() * k)), h = std::max(1, (int)(im.GetHeight() * k));
      vector<BYTE> px((size_t)w * h * 4, 255); Gdiplus::Bitmap b(w, h, w * 4, PixelFormat32bppARGB, px.data());
      { Gdiplus::Graphics g(&b); g.SetSmoothingMode(Gdiplus::SmoothingModeAntiAlias); g.SetInterpolationMode(Gdiplus::InterpolationModeHighQualityBicubic); ok = g.DrawImage(&im, 0, 0, w, h) == Gdiplus::Ok; g.Flush(Gdiplus::FlushIntentionSync); }
      if (ok) out = bmp(w, h, px.data()); } }
  Gdiplus::GdiplusShutdown(tk); return ok;
}
bool wicImage(const wstring& path, string& out) {   // TIFF, RAW, DDS e o que mais o Windows souber abrir
  Com<IWICImagingFactory> fac; Com<IWICBitmapDecoder> dec; Com<IWICBitmapFrameDecode> fr;
  if (FAILED(CoCreateInstance(CLSID_WICImagingFactory, 0, CLSCTX_INPROC_SERVER, IID_IWICImagingFactory, (void**)&fac))) return false;
  if (FAILED(fac->CreateDecoderFromFilename(longPath(path).c_str(), 0, GENERIC_READ, WICDecodeMetadataCacheOnDemand, &dec)) || FAILED(dec->GetFrame(0, &fr))) return false;
  UINT w = 0, h = 0; fr->GetSize(&w, &h); if (!w || !h) return false;
  Com<IWICBitmapSource> src; fr->QueryInterface(IID_IWICBitmapSource, (void**)&src);
  const UINT MAXD = 5000;
  if (std::max(w, h) > MAXD) {
    double k = (double)MAXD / std::max(w, h); Com<IWICBitmapScaler> sc; fac->CreateBitmapScaler(&sc);
    if (SUCCEEDED(sc->Initialize(src, std::max(1u, (UINT)(w * k)), std::max(1u, (UINT)(h * k)), WICBitmapInterpolationModeFant))) sc->QueryInterface(IID_IWICBitmapSource, (void**)&src);
  }
  Com<IWICFormatConverter> cv; fac->CreateFormatConverter(&cv);
  if (FAILED(cv->Initialize(src, GUID_WICPixelFormat32bppBGRA, WICBitmapDitherTypeNone, 0, 0, WICBitmapPaletteTypeCustom))) return false;
  Com<IWICBitmapSource> fin; cv->QueryInterface(IID_IWICBitmapSource, (void**)&fin);
  Com<IWICMetadataQueryReader> mq; UINT o = 1;
  if (SUCCEEDED(fr->GetMetadataQueryReader(&mq))) { PROPVARIANT pv; PropVariantInit(&pv); if (SUCCEEDED(mq->GetMetadataByName(L"System.Photo.Orientation", &pv)) && pv.vt == VT_UI2) o = pv.uiVal; PropVariantClear(&pv); }
  static const int rot[9] = {0, 0, WICBitmapTransformFlipHorizontal, WICBitmapTransformRotate180, WICBitmapTransformFlipVertical, WICBitmapTransformRotate90 | WICBitmapTransformFlipHorizontal, WICBitmapTransformRotate90, WICBitmapTransformRotate270 | WICBitmapTransformFlipHorizontal, WICBitmapTransformRotate270};
  if (o > 1 && o < 9) {
    Com<IWICBitmap> mem; Com<IWICBitmapFlipRotator> fr2;
    if (SUCCEEDED(fac->CreateBitmapFromSource(fin, WICBitmapCacheOnLoad, &mem)) && SUCCEEDED(fac->CreateBitmapFlipRotator(&fr2)) && SUCCEEDED(fr2->Initialize(mem, (WICBitmapTransformOptions)rot[o])))
      fr2->QueryInterface(IID_IWICBitmapSource, (void**)&fin);
  }
  fin->GetSize(&w, &h); vector<BYTE> px((size_t)w * h * 4);
  if (FAILED(fin->CopyPixels(0, w * 4, (UINT)px.size(), px.data()))) return false;
  out = bmp(w, h, px.data()); return true;
}
bool shellImage(const wstring& path, bool icon, int size, string& out) {   // miniatura/ícone que o próprio Windows gera
  Com<IShellItemImageFactory> f; HBITMAP hb = 0;
  if (FAILED(SHCreateItemFromParsingName(path.c_str(), 0, IID_IShellItemImageFactory, (void**)&f))) return false;
  SIZE sz{size, size};
  if (FAILED(f->GetImage(sz, icon ? SIIGBF_ICONONLY : (SIIGBF_THUMBNAILONLY | SIIGBF_BIGGERSIZEOK), &hb)) || !hb) return false;
  BITMAP b{}; GetObjectW(hb, sizeof b, &b); int w = b.bmWidth, h = abs(b.bmHeight);
  vector<BYTE> px((size_t)w * h * 4);
  BITMAPINFO bi{}; bi.bmiHeader = {sizeof(BITMAPINFOHEADER), w, -h, 1, 32, BI_RGB};
  HDC dc = GetDC(0); GetDIBits(dc, hb, 0, h, px.data(), &bi, DIB_RGB_COLORS); ReleaseDC(0, dc); DeleteObject(hb);
  bool any = false; for (size_t i = 3; i < px.size(); i += 4) if (px[i]) { any = true; break; }
  for (size_t i = 0; i < px.size(); i += 4) {
    BYTE a = px[i + 3]; if (!any) { px[i + 3] = 255; continue; }
    if (a && a < 255) for (int c = 0; c < 3; c++) px[i + c] = (BYTE)std::min(255, px[i + c] * 255 / a);  // desfaz alfa pré-multiplicado
  }
  out = bmp(w, h, px.data()); return true;
}
string folderJson(const wstring& path) {
  WIN32_FIND_DATAW d; int files = 0, dirs = 0, listed = 0; wstring list; INT64 total = 0;
  HANDLE h = FindFirstFileW((longPath(path) + L"\\*").c_str(), &d);
  if (h != INVALID_HANDLE_VALUE) {
    do {
      wstring n = d.cFileName; if (n == L"." || n == L".." || (d.dwFileAttributes & FILE_ATTRIBUTE_HIDDEN)) continue;
      bool dir = d.dwFileAttributes & FILE_ATTRIBUTE_DIRECTORY; dir ? dirs++ : files++;
      INT64 sz = ((INT64)d.nFileSizeHigh << 32) | d.nFileSizeLow; if (!dir) total += sz;
      if (listed++ < 300) list += (list.empty() ? L"[" : L",[") + jstr(n) + L"," + (dir ? L"-1" : str(sz)) + L"]";
    } while (FindNextFileW(h, &d) && files + dirs < 20000);
    FindClose(h);
  }
  return narrow(L"{\"files\":" + str(files) + L",\"dirs\":" + str(dirs) + L",\"total\":" + str(total) + L",\"list\":[" + list + L"]}");
}
wstring mimeOf(const wstring& p) {
  static const std::map<wstring, wstring> m = {
    {L".html", L"text/html; charset=utf-8"}, {L".js", L"text/javascript; charset=utf-8"}, {L".mjs", L"text/javascript; charset=utf-8"}, {L".css", L"text/css; charset=utf-8"}, {L".wasm", L"application/wasm"}, {L".json", L"application/json"},
    {L".svg", L"image/svg+xml"}, {L".png", L"image/png"}, {L".apng", L"image/apng"}, {L".jpg", L"image/jpeg"}, {L".jpeg", L"image/jpeg"}, {L".jfif", L"image/jpeg"}, {L".gif", L"image/gif"}, {L".webp", L"image/webp"}, {L".avif", L"image/avif"}, {L".bmp", L"image/bmp"}, {L".ico", L"image/x-icon"}, {L".cur", L"image/x-icon"}, {L".jpe", L"image/jpeg"}, {L".jif", L"image/jpeg"}, {L".mpo", L"image/jpeg"}, {L".dib", L"image/bmp"},
    {L".mp4", L"video/mp4"}, {L".m4v", L"video/mp4"}, {L".mov", L"video/mp4"}, {L".webm", L"video/webm"}, {L".mkv", L"video/webm"}, {L".ogv", L"video/ogg"},
    {L".mp3", L"audio/mpeg"}, {L".m4a", L"audio/mp4"}, {L".aac", L"audio/aac"}, {L".wav", L"audio/wav"}, {L".flac", L"audio/flac"}, {L".ogg", L"audio/ogg"}, {L".opus", L"audio/ogg"}};
  wstring e = PathFindExtensionW(p.c_str()); if (e.empty()) return L"application/octet-stream";
  CharLowerBuffW(&e[0], (DWORD)e.size());
  auto i = m.find(e); return i == m.end() ? L"application/octet-stream" : i->second;
}
string pluginsJson() {
  wstring out; WIN32_FIND_DATAW d; HANDLE h = FindFirstFileW((pluginDir() + L"\\*").c_str(), &d); if (h == INVALID_HANDLE_VALUE) return "[]";
  do { wstring id = d.cFileName; if (!(d.dwFileAttributes & FILE_ATTRIBUTE_DIRECTORY) || !okId(id)) continue; string j; INT64 t; if (!readRange(pluginDir() + L"\\" + id + L"\\plugin.json", 0, 65536, j, t)) continue;
    if (j.rfind("\xEF\xBB\xBF", 0) == 0) j = j.substr(3); int n = MultiByteToWideChar(CP_UTF8, 0, j.data(), (int)j.size(), 0, 0); wstring w(n, 0); MultiByteToWideChar(CP_UTF8, 0, j.data(), (int)j.size(), &w[0], n); out += (out.empty() ? L"{\"id\":" : L",{\"id\":") + jstr(id) + L",\"manifest\":" + jstr(w) + L"}"; } while (FindNextFileW(h, &d));
  FindClose(h); return narrow(L"[" + out + L"]");
}
// Rotas: plugins.json lista os instalados, p/<plugin>/<arquivo> lê um deles, f/ID arquivo (com Range), i/ID imagem convertida, t/ID miniatura, n/ID ícone, d/ID pasta; o resto vem da pasta ui.
void serve(Reply* r, const wstring& rest, const wstring& range, const wstring& path) {
  wchar_t kind = rest.size() > 1 && rest[1] == L'/' ? rest[0] : 0; bool ok = false; INT64 total = 0;
  if (rest == L"plugins.json") { r->body = pluginsJson(); r->type = L"application/json"; ok = true; }
  else if (kind == L'p') {
    size_t q = rest.find(L'/', 2); wstring id = rest.substr(2, q == wstring::npos ? q : q - 2), f = q == wstring::npos ? L"" : rest.substr(q + 1);
    if (okId(id) && okFile(f)) { wstring p = pluginDir() + L"\\" + id + L"\\" + f; for (auto& c : p) if (c == L'/') c = L'\\'; ok = readRange(p, 0, -1, r->body, total); }
    r->type = L"application/octet-stream";
  }
  else if (kind && path.empty()) {}
  else if (kind == L'f') {
    INT64 a = 0, b = -1; bool part = false;
    if (range.rfind(L"bytes=", 0) == 0) { part = true; wchar_t* e; a = _wcstoi64(range.c_str() + 6, &e, 10); if (*e == L'-' && e[1]) b = _wcstoi64(e + 1, 0, 10); }
    INT64 len = part ? std::min<INT64>(b >= 0 ? b - a + 1 : 2 << 20, 16 << 20) : -1;   // pedaços de 2 MB para vídeo
    if (a >= 0 && (!part || len > 0)) ok = readRange(path, a, len, r->body, total);
    r->type = mimeOf(path); r->extra = L"Accept-Ranges: bytes\r\n";
    if (ok && part) {
      if (a >= total) { r->status = 416; r->body.clear(); r->extra += L"Content-Range: bytes */" + str(total) + L"\r\n"; }
      else { r->status = 206; r->extra += L"Content-Range: bytes " + str(a) + L"-" + str(a + (INT64)r->body.size() - 1) + L"/" + str(total) + L"\r\n"; }
    }
  } else if (kind == L'i') { wstring e = PathFindExtensionW(path.c_str()); ok = !lstrcmpiW(e.c_str(), L".emf") || !lstrcmpiW(e.c_str(), L".wmf") ? metafile(path, r->body) : wicImage(path, r->body); r->type = L"image/bmp"; }
  else if (kind == L't') { ok = shellImage(path, false, 1024, r->body); r->type = L"image/bmp"; }
  else if (kind == L'n') { ok = shellImage(path, true, 256, r->body); r->type = L"image/bmp"; }
  else if (kind == L'd') { r->body = folderJson(path); r->type = L"application/json"; ok = true; }
  else if (!kind && rest.find(L"..") == wstring::npos) {
    wstring p = exeDir() + L"\\ui\\" + rest; for (auto& c : p) if (c == L'/') c = L'\\';
    ok = readRange(p, 0, -1, r->body, total); r->type = mimeOf(p);
  }
  if (!ok) { r->status = 404; r->body.clear(); r->type = L"text/plain"; }
}

// ---------- janela ----------
struct Screen { RECT work, full; double scale; };
Screen screenOf(HWND ref) {
  HMONITOR m = MonitorFromWindow(ref ? ref : GetForegroundWindow(), MONITOR_DEFAULTTONEAREST);
  MONITORINFO mi{}; mi.cbSize = sizeof mi; GetMonitorInfoW(m, &mi);
  static auto f = (HRESULT(WINAPI*)(HMONITOR, int, UINT*, UINT*))GetProcAddress(LoadLibraryW(L"shcore.dll"), "GetDpiForMonitor");
  UINT dx = 96, dy = 96; if (f) f(m, 0, &dx, &dy);
  return {mi.rcWork, mi.rcMonitor, dx / 96.0};
}
Screen here() { return screenOf(visible ? wnd : srcWnd); }
void layout() { if (ctl) { RECT r; GetClientRect(wnd, &r); ctl->put_Bounds(r); } }
void place() {   // aplica wantW x wantH mantendo o centro (ou no meio da tela, ao abrir)
  Screen s = here(); RECT a = s.work; int ww = a.right - a.left, wh = a.bottom - a.top, x, y;
  int w = std::min((int)(wantW * s.scale + .5), ww), h = std::min((int)(wantH * s.scale + .5), wh);
  if (visible) { RECT r; GetWindowRect(wnd, &r); x = (r.left + r.right - w) / 2; y = (r.top + r.bottom - h) / 2; }
  else { x = a.left + (ww - w) / 2; y = a.top + (wh - h) / 2; }
  x = std::max((int)a.left, std::min(x, (int)a.right - w)); y = std::max((int)a.top, std::min(y, (int)a.bottom - h));
  SetWindowPos(wnd, HWND_TOPMOST, x, y, w, h, SWP_NOACTIVATE | SWP_SHOWWINDOW);
}
int usedMB() {   // memória dos processos do WebView2 deste app
  UINT32 root = 0; if (!web || FAILED(web->get_BrowserProcessId(&root)) || !root) return 0;
  SIZE_T sum = 0; HANDLE s = CreateToolhelp32Snapshot(TH32CS_SNAPPROCESS, 0); PROCESSENTRY32W e{}; e.dwSize = sizeof e;
  for (BOOL ok = Process32FirstW(s, &e); ok; ok = Process32NextW(s, &e)) if (e.th32ProcessID == root || e.th32ParentProcessID == root)
    if (HANDLE p = OpenProcess(PROCESS_QUERY_LIMITED_INFORMATION, FALSE, e.th32ProcessID)) { PROCESS_MEMORY_COUNTERS_EX m{}; if (GetProcessMemoryInfo(p, (PROCESS_MEMORY_COUNTERS*)&m, sizeof m)) sum += m.PrivateUsage; CloseHandle(p); }
  CloseHandle(s); return (int)(sum >> 20);
}
void ping() { if (!pageReady) return; if (!pingAt) pingAt = GetTickCount64(); post(L"{\"t\":\"ping\"}"); }
void hide() {   // a janela não é destruída: fica fora da tela, já aquecida para a próxima vez
  if (!visible) return;
  visible = false; KillTimer(wnd, T_POLL); KillTimer(wnd, T_SHOW);
  bool mine = GetForegroundWindow() == wnd;
  SetWindowPos(wnd, HWND_NOTOPMOST, -32000, -32000, 0, 0, SWP_NOSIZE | SWP_NOACTIVATE);
  if (mine && srcWnd && IsWindow(srcWnd)) SetForegroundWindow(srcWnd);
  if (fullscreen) { fullscreen = false; DWORD pref = 2; DwmSetWindowAttribute(wnd, 33, &pref, sizeof pref); }
  current.clear(); items.clear(); folderView.reset(); welcomeOpen = false;
  post(L"{\"t\":\"close\"}"); ping(); SetTimer(wnd, T_PING, 4000, 0);
  SetTimer(wnd, T_RECYCLE, 15000, 0);
}
void showNow() {
  KillTimer(wnd, T_SHOW);
  if (fullscreen) return;
  place();
  if (!visible) { visible = true; SetTimer(wnd, T_POLL, 150, 0); SetTimer(wnd, T_PING, 4000, 0); }
}
wstring screenJson() {
  Screen s = here();
  return L"\"sw\":" + str((INT64)((s.work.right - s.work.left) / s.scale)) + L",\"sh\":" + str((INT64)((s.work.bottom - s.work.top) / s.scale)) + L",\"lang\":\"" + LANG_IDS[langIndex()] + L"\",\"langSet\":\"" + langSet() + L"\",\"dark\":" + (dark() ? L"true" : L"false");
}
void load(const wstring& path) {
  current = path; KillTimer(wnd, T_RECYCLE);
  if (!pageReady) return;                       // reciclando: abre assim que a página voltar
  if (++opens > 120 || (opens % 5 == 0 && usedMB() > 900)) { pageReady = false; PostMessageW(wnd, WM_RECYCLE, 0, 0); return; }   // navegando há muito tempo sem fechar
  WIN32_FILE_ATTRIBUTE_DATA a{}; bool ok = GetFileAttributesExW(longPath(path).c_str(), GetFileExInfoStandard, &a);
  INT64 size = ((INT64)a.nFileSizeHigh << 32) | a.nFileSizeLow;
  bool dir = ok && (a.dwFileAttributes & FILE_ATTRIBUTE_DIRECTORY);
  INT64 ms = (((INT64)a.ftLastWriteTime.dwHighDateTime << 32 | a.ftLastWriteTime.dwLowDateTime) / 10000) - 11644473600000LL;
  int id = nextId++; docs[id] = path; while (docs.size() > 6) docs.erase(docs.begin());
  wstring name = path; { size_t p = name.find_last_of(L'\\'); if (p != wstring::npos && p + 1 < name.size()) name = name.substr(p + 1); }
  wchar_t app[256] = L""; DWORD n = 256; wstring ext = dir ? L"" : PathFindExtensionW(path.c_str());
  if (!ext.empty() && AssocQueryStringW(ASSOCF_NONE, ASSOCSTR_FRIENDLYAPPNAME, ext.c_str(), 0, app, &n) != S_OK) app[0] = 0;
  if (!visible) { wantW = 640; wantH = 420; }
  post(L"{\"t\":\"open\",\"id\":" + str(id) + L",\"name\":" + jstr(name) + L",\"size\":" + str(size) + L",\"mtime\":" + str(ms) +
       L",\"dir\":" + (dir ? L"true" : L"false") + L",\"app\":" + jstr(app) + L",\"index\":" + str(itemIdx) + L",\"count\":" + str(items.size()) + L"," + screenJson() + L"}");
  if (!visible) SetTimer(wnd, T_SHOW, 180, 0);  // se o arquivo demorar, mostra a janela com o indicador
}
void openList(vector<wstring> v) {
  if (v.empty()) return;
  welcomeOpen = false; items = std::move(v); itemIdx = 0; load(items[0]);
}
void welcome(const wchar_t* view = L"", const wchar_t* note = L"") {
  if (!pageReady) return;
  welcomeOpen = true; sizeKind.clear(); current.clear(); items.clear();
  post(L"{\"t\":\"welcome\",\"view\":" + jstr(view) + L",\"note\":" + jstr(note) + L",\"auto\":" + wstring(autostart() ? L"true" : L"false") + L"," + screenJson() + L"}");
  wantW = 600; wantH = 570; showNow(); SetForegroundWindow(wnd);
}
void refreshSelection() {      // acompanha setas e cliques no Explorer enquanto a prévia está aberta
  if (!visible) return;
  HWND fg = GetForegroundWindow();
  if (fg == wnd || IsChild(wnd, fg)) return;
  bool top = GetWindowLongW(wnd, GWL_EXSTYLE) & WS_EX_TOPMOST;
  const UINT keep = SWP_NOMOVE | SWP_NOSIZE | SWP_NOACTIVATE;
  if (!isExplorer(fg)) {       // foi para outro programa: a prévia deixa de ficar por cima
    if (top) { SetWindowPos(wnd, HWND_NOTOPMOST, 0, 0, 0, 0, keep); if (fg) SetWindowPos(wnd, fg, 0, 0, 0, 0, keep); }
    return;
  }
  if (!top) SetWindowPos(wnd, HWND_TOPMOST, 0, 0, 0, 0, keep);
  if (welcomeOpen) return;
  HWND dv = focusedFileList(fg); if (!dv) return;
  Com<IFolderView2> fv; if (!findView(fg, dv, fv)) return;
  auto v = selection(fv); if (v.empty() || v == items) return;
  srcWnd = fg; folderView = fv; items = v; itemIdx = 0; if (v[0] != current) load(v[0]);
}
void navigate(int d) {         // setas com o foco na própria prévia
  if (items.size() > 1) { int n = (int)items.size(); itemIdx = (itemIdx + d + n) % n; load(items[itemIdx]); return; }
  if (!folderView) return;
  int i = -1, n = 0; folderView->GetSelectedItem(-1, &i); folderView->ItemCount(SVGIO_ALLVIEW, &n);
  if (i < 0 || i + d < 0 || i + d >= n) return;
  folderView->SelectItem(i + d, SVSI_SELECT | SVSI_DESELECTOTHERS | SVSI_ENSUREVISIBLE | SVSI_FOCUSED);
  auto v = selection(folderView); if (!v.empty()) { items = v; itemIdx = 0; load(v[0]); }
}
void toggleFull() {
  RECT r;
  if (!fullscreen) { GetWindowRect(wnd, &restoreRc); r = screenOf(wnd).full; } else r = restoreRc;
  fullscreen = !fullscreen;
  SetWindowPos(wnd, HWND_TOPMOST, r.left, r.top, r.right - r.left, r.bottom - r.top, 0);
  if (fullscreen) SetForegroundWindow(wnd);
  DWORD pref = fullscreen ? 1 : 2; DwmSetWindowAttribute(wnd, 33, &pref, sizeof pref);
  post(wstring(L"{\"t\":\"full\",\"on\":") + (fullscreen ? L"true}" : L"false}"));
}
void tray(DWORD op);
void onMessage(const wstring& m) {
  vector<wstring> a; for (size_t p = 0;;) { size_t q = m.find(L'|', p); a.push_back(m.substr(p, q == wstring::npos ? q : q - p)); if (q == wstring::npos) break; p = q + 1; }
  const wstring& c = a[0]; auto num = [&](size_t i) { return i < a.size() ? _wtoi(a[i].c_str()) : 0; };
  if (c == L"ready") {
    pageReady = true; KillTimer(wnd, T_READY);
    if (!pendingFile.empty()) { auto f = pendingFile; pendingFile.clear(); openList({f}); }
    else if (!current.empty() && !items.empty()) load(current); else if (!silent) welcome();
  }
  else if (c == L"size") { if (current.empty() || docs.empty() || num(1) != docs.rbegin()->first) return; wantW = num(2); wantH = num(3); sizeKind = a.size() > 4 ? a[4] : L""; savedSize(sizeKind, wantW, wantH); showNow(); }
  else if (c == L"tipo") { if (!visible && a.size() > 1) savedSize(a[1], wantW, wantH); }
  else if (c == L"pong") pingAt = 0;
  else if (c == L"foco") { if (visible && GetForegroundWindow() != wnd) { SetForegroundWindow(wnd); if (ctl) ctl->MoveFocus(0); } }
  else if (c == L"close") hide();
  else if (c == L"nav") navigate(num(1));
  else if (c == L"full") toggleFull();
  else if (c == L"move" && !fullscreen) { ReleaseCapture(); PostMessageW(wnd, WM_NCLBUTTONDOWN, HTCAPTION, 0); }
  else if (c == L"edge" && !fullscreen && num(1) >= HTLEFT && num(1) <= HTBOTTOMRIGHT) { ReleaseCapture(); PostMessageW(wnd, WM_NCLBUTTONDOWN, num(1), 0); }
  else if (c == L"open" && !current.empty()) { wstring f = current; hide(); ShellExecuteW(0, 0, f.c_str(), 0, 0, SW_SHOWNORMAL); }
  else if (c == L"licencas") { wstring f = exeDir() + L"\\LICENCAS.txt"; hide(); ShellExecuteW(0, L"open", f.c_str(), 0, 0, SW_SHOWNORMAL); }
  else if (c == L"plugin-inicio" && a.size() == 2 && okId(a[1])) pluginBegin(a[1]);
  else if (c == L"plugin-arquivo" && a.size() == 4 && okId(a[1])) pluginFile(a[1], a[2], a[3]);
  else if (c == L"plugin-fim" && a.size() == 2 && okId(a[1])) { bool ok = pluginEnd(a[1]); welcome(L"plugins", TR(ok ? S_noteOk : S_noteFail)); }
  else if (c == L"plugin-remover" && a.size() == 2 && okId(a[1])) { wipeDir(pluginDir() + L"\\" + a[1]); welcome(L"plugins", TR(S_noteGone)); }
  else if (c == L"plugin-pasta") { wstring p = pluginDir(); SHCreateDirectoryExW(0, p.c_str(), 0); hide(); ShellExecuteW(0, L"open", p.c_str(), 0, 0, SW_SHOWNORMAL); }
  else if (c == L"idioma" && a.size() > 1) { setLangKey(a[1]); tray(NIM_MODIFY); welcome(); }
  else if (c == L"auto") setAutostart(num(1));
  else if (c == L"url") { wstring u = m.substr(4); if (u.rfind(L"https://", 0) == 0 || u.rfind(L"http://", 0) == 0) ShellExecuteW(0, L"open", u.c_str(), 0, 0, SW_SHOWNORMAL); }
}

// ---------- WebView2 ----------
void restartSelf() {   // se o componente da Microsoft cair, reabre sozinho em segundo plano
  static bool once = false; if (once) return; once = true;
  if (GetTickCount64() - (UINT64)GetPropW(wnd, L"inicio") < 5000) { PostMessageW(wnd, WM_COMMAND, M_QUIT, 0); return; }
  wstring c = L"\"" + exePath() + L"\" --silent --wait"; STARTUPINFOW si{}; si.cb = sizeof si; PROCESS_INFORMATION pi;
  if (CreateProcessW(0, &c[0], 0, 0, 0, 0, 0, 0, &si, &pi)) { CloseHandle(pi.hThread); CloseHandle(pi.hProcess); }
  PostMessageW(wnd, WM_COMMAND, M_QUIT, 0);
}
void onResource(WvResArgs* args) {
  Com<WvRequest> rq; Com<WvReqHeaders> hd; LPWSTR u = 0; args->get_Request(&rq); if (!rq) return; rq->get_Uri(&u);
  wstring uri = u ? u : L"", range, path; CoTaskMemFree(u); rq->get_Headers(&hd);
  if (hd) { BOOL has = FALSE; hd->Contains(L"Range", &has); if (has) { LPWSTR v = 0; if (SUCCEEDED(hd->GetHeader(L"Range", &v)) && v) { range = v; CoTaskMemFree(v); } } }
  if (uri.rfind(ORIGIN, 0) != 0) return;
  wstring rest = uri.substr(wcslen(ORIGIN)); rest = rest.substr(0, rest.find_first_of(L"?#"));
  if (rest.size() > 2 && rest[1] == L'/') { auto i = docs.find(_wtoi(rest.c_str() + 2)); if (i != docs.end()) path = i->second; }
  auto* r = new Reply; r->args.p = args; args->AddRef(); args->GetDeferral(&r->def);
  std::thread([=] {
    CoInitializeEx(0, COINIT_APARTMENTTHREADED); serve(r, rest, range, path); CoUninitialize();
    PostMessageW(wnd, WM_REPLY, 0, (LPARAM)r);
  }).detach();
}
void finishReply(Reply* r) {
  IStream* st = r->body.empty() ? nullptr : SHCreateMemStream((const BYTE*)r->body.data(), (UINT)r->body.size());
  bool fixed = r->type.rfind(L"text/", 0) == 0 || r->type == L"application/wasm";
  wstring h = L"Content-Type: " + r->type + L"\r\nCache-Control: " + (fixed ? L"no-cache" : L"no-store") + L"\r\n" + r->extra + L"Content-Length: " + str(r->body.size());
  Com<WvResponse> rs; env->CreateResponse(st, r->status, r->status == 206 ? L"Partial Content" : r->status == 200 ? L"OK" : L"Error", h.c_str(), &rs);
  if (rs) r->args->put_Response(rs);
  if (r->def) r->def->Complete();
  if (st) st->Release();
  delete r;
}
void noRuntime() {
  if (MessageBoxW(0, TR(S_needWebView), APPNAME, MB_YESNO | MB_ICONINFORMATION) == IDYES)
    ShellExecuteW(0, L"open", L"https://go.microsoft.com/fwlink/p/?LinkId=2124703", 0, 0, SW_SHOWNORMAL);
  PostMessageW(wnd, WM_COMMAND, M_QUIT, 0);
}
void onController(WvController* c) {
  if (!c) { noRuntime(); return; }
  ctl.p = c; c->AddRef(); c->get_CoreWebView2(&web); INT64 tk;
  Com<WvController2> c2; if (SUCCEEDED(c->QueryInterface(IID_WvController2, (void**)&c2))) c2->put_Bg(dark() ? WvColor{255, 32, 32, 34} : WvColor{255, 250, 250, 250});
  Com<WvSettings> st; if (SUCCEEDED(web->get_Settings(&st))) { st->put_StatusBar(FALSE); st->put_DevTools(FALSE); st->put_ContextMenus(FALSE); st->put_HostObjects(FALSE); st->put_Zoom(FALSE); st->put_ErrorPage(FALSE); }
  web->add_WebMessageReceived(wvHandler<WebView*, WvMsgArgs*>(IID_WebMsg, [](WebView*, WvMsgArgs* a) { LPWSTR s = 0; if (SUCCEEDED(a->TryGetString(&s)) && s) { wstring m = s; CoTaskMemFree(s); onMessage(m); } return S_OK; }), &tk);
  web->add_NavigationStarting(wvHandler<WebView*, WvNavArgs*>(IID_NavStart, [](WebView*, WvNavArgs* a) { LPWSTR s = 0; a->get_Uri(&s); if (!s || wcsncmp(s, ORIGIN, wcslen(ORIGIN))) a->put_Cancel(TRUE); CoTaskMemFree(s); return S_OK; }), &tk);
  web->add_NewWindowRequested(wvHandler<WebView*, WvNewWinArgs*>(IID_NewWin, [](WebView*, WvNewWinArgs* a) { a->put_Handled(TRUE); return S_OK; }), &tk);
  web->add_ProcessFailed(wvHandler<WebView*, WvFailArgs*>(IID_ProcFail, [](WebView*, WvFailArgs* a) { int k = 0; a->get_Kind(&k); if (k <= 2) restartSelf(); return S_OK; }), &tk);  // 0 navegador, 1 página, 2 página travada
  web->AddWebResourceRequestedFilter(ORIGIN L"*", 0);
  web->add_WebResourceRequested(wvHandler<WebView*, WvResArgs*>(IID_ResReq, [](WebView*, WvResArgs* a) { onResource(a); return S_OK; }), &tk);
  c->put_IsVisible(TRUE); layout(); web->Navigate(ORIGIN L"index.html");
}
HRESULT newController() { return env->CreateController(wnd, wvHandler<HRESULT, WvController*>(IID_CtlDone, [](HRESULT, WvController* c) { onController(c); return S_OK; })); }
void recycle() {
  opens = 0; pageReady = false; silent = true; pingAt = 0; SetTimer(wnd, T_READY, 15000, 0);
  if (ctl) ctl->Close();
  web.reset(); ctl.reset(); if (env) newController();
}
void startWebView() {
  SetEnvironmentVariableW(L"WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS", L"--disable-features=CalculateNativeWinOcclusion --disable-renderer-backgrounding --disable-background-timer-throttling --disable-backgrounding-occluded-windows --autoplay-policy=no-user-gesture-required");
  wchar_t ap[MAX_PATH]; SHGetFolderPathW(0, CSIDL_LOCAL_APPDATA, 0, 0, ap); wstring data = wstring(ap) + L"\\BoltPreviewDados"; CreateDirectoryW(data.c_str(), 0);
  typedef HRESULT(WINAPI * Create)(LPCWSTR, LPCWSTR, IUnknown*, IUnknown*);
  HMODULE dll = LoadLibraryW((exeDir() + L"\\WebView2Loader.dll").c_str());
  auto create = dll ? (Create)GetProcAddress(dll, "CreateCoreWebView2EnvironmentWithOptions") : nullptr;
  if (!create) { MessageBoxW(0, TR(S_noLoader), APPNAME, MB_ICONERROR); PostQuitMessage(1); return; }
  HRESULT hr = create(0, data.c_str(), 0, wvHandler<HRESULT, WvEnv*>(IID_EnvDone, [](HRESULT h, WvEnv* e) -> HRESULT {
    if (FAILED(h) || !e) { noRuntime(); return S_OK; }
    env.p = e; e->AddRef();
    return newController();
  }));
  if (FAILED(hr)) noRuntime();
}

// ---------- ícone perto do relógio ----------
void tray(DWORD op) {
  NOTIFYICONDATAW n{}; n.cbSize = sizeof n; n.hWnd = wnd; n.uID = 1; n.uFlags = NIF_ICON | NIF_MESSAGE | NIF_TIP; n.uCallbackMessage = WM_TRAY;
  n.hIcon = (HICON)LoadImageW(hInst, MAKEINTRESOURCEW(1), IMAGE_ICON, GetSystemMetrics(SM_CXSMICON), GetSystemMetrics(SM_CYSMICON), LR_SHARED);
  lstrcpynW(n.szTip, (L"BoltPreview: " + wstring(TR(enabled ? S_hello : S_paused))).c_str(), 128); Shell_NotifyIconW(op, &n);
}
void trayMenu() {
  HMENU m = CreatePopupMenu();
  AppendMenuW(m, MF_STRING | (enabled ? MF_CHECKED : 0), M_ON, TR(S_active));
  AppendMenuW(m, MF_STRING | (autostart() ? MF_CHECKED : 0), M_AUTO, TR(S_autostart));
  AppendMenuW(m, MF_STRING, M_SIZES, TR(S_sizes));
  AppendMenuW(m, MF_STRING, M_PLUGINS, TR(S_plugins));
  { HMENU g = CreatePopupMenu(); wstring v = langSet(); static const wchar_t* const names[] = {L"English", L"Português", L"Español", L"Italiano", L"Deutsch", L"简体中文", L"日本語", L"한국어", L"Русский"};
    AppendMenuW(g, MF_STRING | (v == L"auto" ? MF_CHECKED : 0), M_LANG, TR(S_autoLang)); AppendMenuW(g, MF_SEPARATOR, 0, 0);
    for (int i = 0; i < LANGN; i++) AppendMenuW(g, MF_STRING | (v == LANG_IDS[i] ? MF_CHECKED : 0), M_LANG + 1 + i, names[i]);
    wstring t = TR(S_language); if (t != L"Language") t += L" (Language)"; AppendMenuW(m, MF_POPUP, (UINT_PTR)g, t.c_str()); }
  AppendMenuW(m, MF_STRING, M_HELP, TR(S_help)); AppendMenuW(m, MF_STRING, M_ABOUT, TR(S_about)); AppendMenuW(m, MF_SEPARATOR, 0, 0); AppendMenuW(m, MF_STRING, M_QUIT, TR(S_quit));
  POINT p; GetCursorPos(&p); SetForegroundWindow(wnd); TrackPopupMenu(m, TPM_RIGHTBUTTON, p.x, p.y, 0, wnd, 0); DestroyMenu(m);
}

LRESULT CALLBACK proc(HWND h, UINT m, WPARAM w, LPARAM l) {
  if (msgTaskbar && m == msgTaskbar) { tray(NIM_ADD); return 0; }
  switch (m) {
    case WM_SPACE: {
      HWND fg = (HWND)w; if (visible && !welcomeOpen) { hide(); return 0; }
      if (welcomeOpen) hide();
      HWND dv = focusedFileList(fg); Com<IFolderView2> fv;
      if (dv && findView(fg, dv, fv)) { auto v = selection(fv); if (!v.empty()) { srcWnd = fg; folderView = fv; openList(v); } }
#ifdef TESTE_WINE
      else if (dv) { srcWnd = fg; openList({L"C:\\fotos\\rot6.tif"}); }
#endif
      return 0; }
    case WM_HIDE: hide(); return 0;
    case WM_REFRESH: SetTimer(h, T_REFRESH, 20, 0); return 0;
    case WM_RECYCLE: recycle(); return 0;
    case WM_REPLY: finishReply((Reply*)l); return 0;
    case WM_TIMER:
      if (w == T_POLL) refreshSelection();
      if (w == T_REFRESH) { KillTimer(h, T_REFRESH); refreshSelection(); }
      if (w == T_SHOW) showNow();
      if (w == T_RECYCLE) { KillTimer(h, T_RECYCLE); if (!visible && current.empty() && (opens >= 40 || usedMB() > 500)) { pageReady = false; PostMessageW(h, WM_RECYCLE, 0, 0); } }
      if (w == T_READY) { KillTimer(h, T_READY); if (!pageReady) restartSelf(); }
      if (w == T_PING) {        // página congelada: 4 s se já foi fechada, 30 s se ainda está aberta
        if (pingAt && GetTickCount64() - pingAt > (visible ? 30000u : 3500u)) { KillTimer(h, T_PING); restartSelf(); }
        else if (!visible && !pingAt) KillTimer(h, T_PING); else ping();
      }
      return 0;
    case WM_COPYDATA: {
      auto* c = (COPYDATASTRUCT*)l; wstring f((wchar_t*)c->lpData, c->cbData / 2); while (!f.empty() && !f.back()) f.pop_back();
      if (f.empty()) welcome(); else { srcWnd = GetForegroundWindow(); folderView.reset(); openList({f}); }
      return TRUE; }
    case WM_TRAY: if (LOWORD(l) == WM_RBUTTONUP) trayMenu(); else if (LOWORD(l) == WM_LBUTTONUP) welcome(); return 0;
    case WM_COMMAND:
      if (w >= M_LANG && w <= (WPARAM)M_LANG + LANGN) { setLangKey(w == M_LANG ? L"auto" : LANG_IDS[w - M_LANG - 1]); tray(NIM_MODIFY); if (welcomeOpen) welcome(); }
      else if (w == M_ON) { enabled = !enabled; tray(NIM_MODIFY); } else if (w == M_AUTO) setAutostart(!autostart()); else if (w == M_HELP) welcome(); else if (w == M_ABOUT) welcome(L"about"); else if (w == M_PLUGINS) welcome(L"plugins"); else if (w == M_SIZES) RegDeleteTreeW(HKEY_CURRENT_USER, SIZEKEY); else if (w == M_QUIT) DestroyWindow(h);
      return 0;
    case WM_NCCALCSIZE: if (w) return 0; break;       // sem moldura; o estilo só dá sombra e redimensionamento
    case WM_NCACTIVATE: return DefWindowProcW(h, m, w, -1);
    case WM_GETMINMAXINFO: { auto* i = (MINMAXINFO*)l; double s = GetDpiForWindow(h) / 96.0; i->ptMinTrackSize = {(LONG)(320 * s), (LONG)(200 * s)}; return 0; }
    case WM_ENTERSIZEMOVE: atGrab = cssSize(); return 0;
    case WM_EXITSIZEMOVE: { SIZE s = cssSize(); if (visible && !fullscreen && (abs(s.cx - atGrab.cx) > 2 || abs(s.cy - atGrab.cy) > 2)) saveSize(sizeKind, s); return 0; }
    case WM_SIZE: layout(); return 0;
    case WM_MOVE: if (ctl) ctl->NotifyParentWindowPositionChanged(); return 0;
    case WM_SETFOCUS: if (ctl && visible) ctl->MoveFocus(0); return 0;
    case WM_DPICHANGED: if (visible) { auto* r = (RECT*)l; SetWindowPos(h, 0, r->left, r->top, r->right - r->left, r->bottom - r->top, SWP_NOZORDER | SWP_NOACTIVATE); } return 0;
    case WM_ERASEBKGND: { RECT r; GetClientRect(h, &r); HBRUSH b = CreateSolidBrush(dark() ? RGB(32, 32, 34) : RGB(250, 250, 250)); FillRect((HDC)w, &r, b); DeleteObject(b); return 1; }
    case WM_CLOSE: hide(); return 0;
    case WM_DESTROY: tray(NIM_DELETE); if (ctl) ctl->Close(); PostThreadMessageW(hookThread, WM_QUIT, 0, 0); PostQuitMessage(0); return 0;
  }
  return DefWindowProcW(h, m, w, l);
}

int selfTest(int argc, wchar_t** argv) {   // BoltPreview.exe --teste <pasta de saída> <arquivos...>: exercita leitura e conversão
  auto put = [](const wstring& p, const string& s, DWORD access, DWORD mode) { DWORD n; HANDLE o = CreateFileW(p.c_str(), access, 0, 0, mode, 0, 0); WriteFile(o, s.data(), (DWORD)s.size(), &n, 0); CloseHandle(o); };
  wstring out = argv[2];
  for (int i = 3; i < argc; i++) for (const wchar_t* k : {L"i/1", L"t/1", L"n/1", L"d/1", L"f/1"}) {
    Reply r; serve(&r, k, k[0] == L'f' ? L"bytes=5-99" : L"", argv[i]);
    put(out + L"\\log.txt", narrow(wstring(1, k[0]) + L" " + PathFindFileNameW(argv[i]) + L" " + str(r.status) + L" " + r.type + L" " + str(r.body.size()) + L" " + r.extra) + "\n", FILE_APPEND_DATA, OPEN_ALWAYS);
    if (r.status == 200) put(out + L"\\" + PathFindFileNameW(argv[i]) + L"." + k[0], r.body, GENERIC_WRITE, CREATE_ALWAYS);
  }
  return 0;
}

int WINAPI wWinMain(HINSTANCE hi, HINSTANCE, LPWSTR, int) {
  hInst = hi; OleInitialize(0);
  int argc; wchar_t** argv = CommandLineToArgvW(GetCommandLineW(), &argc); wstring file; bool wait = false;
  if (argc > 3 && !wcscmp(argv[1], L"--teste")) return selfTest(argc, argv);
  const wchar_t* CLS = L"BoltPreviewJanela";
  for (int i = 1; i < argc; i++) {
    wstring a = argv[i];
    if (a == L"--silent") silent = true; else if (a == L"--wait") wait = true;
    else if (a == L"--sair") {   // usado pelo instalador para fechar a versão em uso
      if (HWND o = FindWindowW(CLS, 0)) { PostMessageW(o, WM_COMMAND, M_QUIT, 0); for (int k = 0; k < 50 && IsWindow(o); k++) Sleep(100); Sleep(400); }
      return 0;
    } else { vector<wchar_t> f(32768); GetFullPathNameW(a.c_str(), 32768, f.data(), 0); file = f.data(); }
  }
  if (wait) for (int k = 0; k < 50 && FindWindowW(CLS, 0); k++) Sleep(100);
  CreateMutexW(0, FALSE, L"Local\\BoltPreviewUnico");
  if (GetLastError() == ERROR_ALREADY_EXISTS && !wait) {
    HWND o = 0; for (int k = 0; k < 30 && !(o = FindWindowW(CLS, 0)); k++) Sleep(100);
    if (o && !silent) { DWORD pid; GetWindowThreadProcessId(o, &pid); AllowSetForegroundWindow(pid); COPYDATASTRUCT c{1, (DWORD)(file.size() + 1) * 2, (void*)file.c_str()}; SendMessageW(o, WM_COPYDATA, 0, (LPARAM)&c); }
    return 0;
  }
  msgTaskbar = RegisterWindowMessageW(L"TaskbarCreated");
  WNDCLASSW wc{}; wc.lpfnWndProc = proc; wc.hInstance = hi; wc.lpszClassName = CLS; wc.hCursor = LoadCursorW(0, (LPCWSTR)IDC_ARROW); wc.hIcon = LoadIconW(hi, MAKEINTRESOURCEW(1)); RegisterClassW(&wc);
  wnd = CreateWindowExW(WS_EX_TOOLWINDOW, CLS, APPNAME, WS_POPUP | WS_THICKFRAME | WS_CLIPCHILDREN, -32000, -32000, 900, 640, 0, 0, hi, 0);
  SetPropW(wnd, L"inicio", (HANDLE)GetTickCount64());
  DWORD pref = 2; DwmSetWindowAttribute(wnd, 33, &pref, sizeof pref); BOOL dk = dark(); DwmSetWindowAttribute(wnd, 20, &dk, sizeof dk);
  ShowWindow(wnd, SW_SHOWNOACTIVATE); SetWindowPos(wnd, 0, -32000, -32000, 900, 640, SWP_NOZORDER | SWP_NOACTIVATE | SWP_FRAMECHANGED);
  pendingFile = file; if (!file.empty()) srcWnd = GetForegroundWindow();
  tray(NIM_ADD); std::thread(hookLoop).detach(); startWebView();
  MSG m; while (GetMessageW(&m, 0, 0, 0) > 0) { TranslateMessage(&m); DispatchMessageW(&m); }
  ExitProcess(0);
}
