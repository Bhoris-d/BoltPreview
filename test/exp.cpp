#include <windows.h>
#include <stdio.h>
static BOOL CALLBACK e(HWND h, LPARAM d) { char c[99]; GetClassNameA(h, c, 99); RECT r; GetWindowRect(h, &r); if (IsWindowVisible(h)) printf("%*s%s %ld,%ld %ldx%ld\n", (int)d, "", c, r.left, r.top, r.right-r.left, r.bottom-r.top); if (d < 1) EnumChildWindows(h, e, 4); return 1; }
int main() { EnumWindows(e, 0); GUITHREADINFO g{}; g.cbSize = sizeof g; HWND f = GetForegroundWindow(); GetGUIThreadInfo(GetWindowThreadProcessId(f, 0), &g); char c[99] = "", k[99] = ""; GetClassNameA(f, c, 99); GetClassNameA(g.hwndFocus, k, 99); printf("FG %s FOCO %s\n", c, k); }
