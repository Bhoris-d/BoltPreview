// Declarações mínimas das interfaces COM do WebView2 (ordem da vtable igual ao SDK).
#pragma once
#include <windows.h>
#include <objidl.h>
#define S STDMETHODCALLTYPE
#define SKIP(n) virtual HRESULT S n() = 0;
#define EVT(n) virtual HRESULT S add_##n(IUnknown*, INT64*) = 0; virtual HRESULT S remove_##n(INT64) = 0;

struct WvSettings : IUnknown {
  SKIP(a1) SKIP(a2) SKIP(a3) SKIP(a4) SKIP(a5) SKIP(a6)
  virtual HRESULT S get_StatusBar(BOOL*) = 0; virtual HRESULT S put_StatusBar(BOOL) = 0;
  virtual HRESULT S get_DevTools(BOOL*) = 0; virtual HRESULT S put_DevTools(BOOL) = 0;
  virtual HRESULT S get_ContextMenus(BOOL*) = 0; virtual HRESULT S put_ContextMenus(BOOL) = 0;
  virtual HRESULT S get_HostObjects(BOOL*) = 0; virtual HRESULT S put_HostObjects(BOOL) = 0;
  virtual HRESULT S get_Zoom(BOOL*) = 0; virtual HRESULT S put_Zoom(BOOL) = 0;
  virtual HRESULT S get_ErrorPage(BOOL*) = 0; virtual HRESULT S put_ErrorPage(BOOL) = 0;
};

struct WebView : IUnknown {
  virtual HRESULT S get_Settings(WvSettings**) = 0;
  virtual HRESULT S get_Source(LPWSTR*) = 0;
  virtual HRESULT S Navigate(LPCWSTR) = 0;
  virtual HRESULT S NavigateToString(LPCWSTR) = 0;
  EVT(NavigationStarting) EVT(ContentLoading) EVT(SourceChanged) EVT(HistoryChanged)
  EVT(NavigationCompleted) EVT(FrameNavigationStarting) EVT(FrameNavigationCompleted)
  EVT(ScriptDialogOpening) EVT(PermissionRequested) EVT(ProcessFailed)
  SKIP(AddScript) SKIP(RemoveScript)
  virtual HRESULT S ExecuteScript(LPCWSTR, IUnknown*) = 0;
  SKIP(CapturePreview)
  virtual HRESULT S Reload() = 0;
  virtual HRESULT S PostWebMessageAsJson(LPCWSTR) = 0;
  virtual HRESULT S PostWebMessageAsString(LPCWSTR) = 0;
  EVT(WebMessageReceived)
  SKIP(CallDevTools) virtual HRESULT S get_BrowserProcessId(UINT32*) = 0; SKIP(CanGoBack) SKIP(CanGoForward) SKIP(GoBack) SKIP(GoForward)
  SKIP(GetDevToolsReceiver) SKIP(Stop)
  EVT(NewWindowRequested) EVT(DocumentTitleChanged)
  SKIP(DocumentTitle) SKIP(AddHostObject) SKIP(RemoveHostObject) SKIP(OpenDevTools)
  EVT(ContainsFullScreenElementChanged)
  virtual HRESULT S get_ContainsFullScreenElement(BOOL*) = 0;
  EVT(WebResourceRequested)
  virtual HRESULT S AddWebResourceRequestedFilter(LPCWSTR, int) = 0;
};

struct WvController : IUnknown {
  virtual HRESULT S get_IsVisible(BOOL*) = 0; virtual HRESULT S put_IsVisible(BOOL) = 0;
  virtual HRESULT S get_Bounds(RECT*) = 0; virtual HRESULT S put_Bounds(RECT) = 0;
  virtual HRESULT S get_Zoom(double*) = 0; virtual HRESULT S put_Zoom(double) = 0;
  EVT(ZoomFactorChanged)
  SKIP(SetBoundsAndZoom)
  virtual HRESULT S MoveFocus(int) = 0;
  EVT(MoveFocusRequested) EVT(GotFocus) EVT(LostFocus) EVT(AcceleratorKeyPressed)
  virtual HRESULT S get_ParentWindow(HWND*) = 0; virtual HRESULT S put_ParentWindow(HWND) = 0;
  virtual HRESULT S NotifyParentWindowPositionChanged() = 0;
  virtual HRESULT S Close() = 0;
  virtual HRESULT S get_CoreWebView2(WebView**) = 0;
};
struct WvColor { BYTE A, R, G, B; };
struct WvController2 : WvController {
  virtual HRESULT S get_Bg(WvColor*) = 0; virtual HRESULT S put_Bg(WvColor) = 0;
};
static const GUID IID_WvController2 = {0xc979903e,0xd4ca,0x4228,{0x92,0xeb,0x47,0xee,0x3f,0xa9,0x6e,0xab}};

struct WvResponse : IUnknown {};
struct WvEnv : IUnknown {
  virtual HRESULT S CreateController(HWND, IUnknown*) = 0;
  virtual HRESULT S CreateResponse(IStream*, int, LPCWSTR, LPCWSTR, WvResponse**) = 0;
};
struct WvReqHeaders : IUnknown {
  virtual HRESULT S GetHeader(LPCWSTR, LPWSTR*) = 0; SKIP(GetHeaders)
  virtual HRESULT S Contains(LPCWSTR, BOOL*) = 0;
};
struct WvRequest : IUnknown {
  virtual HRESULT S get_Uri(LPWSTR*) = 0; SKIP(SetUri) SKIP(Method) SKIP(SetMethod) SKIP(Content) SKIP(SetContent)
  virtual HRESULT S get_Headers(WvReqHeaders**) = 0;
};
struct WvDeferral : IUnknown { virtual HRESULT S Complete() = 0; };
struct WvResArgs : IUnknown {
  virtual HRESULT S get_Request(WvRequest**) = 0; SKIP(Response)
  virtual HRESULT S put_Response(WvResponse*) = 0;
  virtual HRESULT S GetDeferral(WvDeferral**) = 0;
};
struct WvMsgArgs : IUnknown {
  SKIP(Source) SKIP(AsJson)
  virtual HRESULT S TryGetString(LPWSTR*) = 0;
};
struct WvNavArgs : IUnknown {
  virtual HRESULT S get_Uri(LPWSTR*) = 0; SKIP(User) SKIP(Redir) SKIP(Hdrs) SKIP(GetCancel)
  virtual HRESULT S put_Cancel(BOOL) = 0;
};
struct WvNewWinArgs : IUnknown {
  virtual HRESULT S get_Uri(LPWSTR*) = 0; SKIP(SetNew) SKIP(GetNew)
  virtual HRESULT S put_Handled(BOOL) = 0;
};
struct WvFailArgs : IUnknown { virtual HRESULT S get_Kind(int*) = 0; };

// Handler genérico: Invoke(A, B) -> lambda. Todos os handlers do WebView2 têm dois argumentos.
template <class A, class B, class F> struct WvHandler : IUnknown {
  LONG refs = 0; GUID iid; F fn;
  WvHandler(const GUID& i, F f) : iid(i), fn(f) {}
  HRESULT S QueryInterface(REFIID r, void** p) override {
    if (r == IID_IUnknown || r == iid) { *p = this; AddRef(); return S_OK; }
    *p = nullptr; return E_NOINTERFACE;
  }
  ULONG S AddRef() override { return InterlockedIncrement(&refs); }
  ULONG S Release() override { LONG n = InterlockedDecrement(&refs); if (!n) delete this; return n; }
  virtual HRESULT S Invoke(A a, B b) { return fn(a, b); }
};
template <class A, class B, class F> IUnknown* wvHandler(const GUID& i, F f) { return new WvHandler<A, B, F>(i, f); }

static const GUID IID_EnvDone  = {0x4e8a3389,0xc9d8,0x4bd2,{0xb6,0xb5,0x12,0x4f,0xee,0x6c,0xc1,0x4d}};
static const GUID IID_CtlDone  = {0x6c4819f3,0xc9b7,0x4260,{0x81,0x27,0xc9,0xf5,0xbd,0xe7,0xf6,0x8c}};
static const GUID IID_NavStart = {0x9adbe429,0xf36d,0x432b,{0x9d,0xdc,0xf8,0x88,0x1f,0xbd,0x76,0xe3}};
static const GUID IID_NewWin   = {0xd4c185fe,0xc81c,0x4989,{0x97,0xaf,0x2d,0x3f,0xa7,0xab,0x56,0x51}};
static const GUID IID_ProcFail = {0x79e0aea4,0x990b,0x42d9,{0xaa,0x1d,0x0f,0xcc,0x2e,0x5b,0xc7,0xf1}};
static const GUID IID_WebMsg   = {0x57213f19,0x00e6,0x49fa,{0x8e,0x07,0x89,0x8e,0xa0,0x1e,0xcb,0xd2}};
static const GUID IID_ResReq   = {0xab00b74c,0x15f1,0x4646,{0x80,0xe8,0xe7,0x63,0x41,0xd2,0x5d,0x71}};
#undef S
#undef SKIP
#undef EVT
