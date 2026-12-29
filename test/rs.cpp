#include <windows.h>
#include <stdio.h>
#include <stdlib.h>
int main(int n, char** a) { HWND h = FindWindowA("BoltPreviewJanela", 0); RECT r; if (n > 2) { int m = atoi(a[1]); if (m == 1) { SendMessage(h, WM_ENTERSIZEMOVE, 0, 0); SetWindowPos(h, 0, 100, 60, atoi(a[2]), atoi(a[3]), SWP_NOZORDER | SWP_NOACTIVATE); SendMessage(h, WM_EXITSIZEMOVE, 0, 0); } else if (m == 2) { SendMessage(h, WM_ENTERSIZEMOVE, 0, 0); SetWindowPos(h, 0, 10, 10, 0, 0, SWP_NOSIZE | SWP_NOZORDER); SendMessage(h, WM_EXITSIZEMOVE, 0, 0); } else if (m == 3) PostMessage(h, WM_COMMAND, atoi(a[2]), 0); else if (m == 4) PostMessage(h, WM_CLOSE, 0, 0); Sleep(500); } GetWindowRect(h, &r); printf("%ldx%ld em %ld,%ld\n", r.right - r.left, r.bottom - r.top, r.left, r.top); }
