#!/usr/bin/env python3
"""strings.txt -> ui-src/strings.js, src/strings.h, i18n/installer.nsh"""
import json, os, re
D = os.path.dirname(os.path.abspath(__file__)); R = os.path.dirname(D)
L = ['en', 'pt', 'es', 'it', 'de', 'zh', 'ja', 'ko', 'ru']
NS = dict(en='ENGLISH', pt='PORTUGUESEBR', es='SPANISH', it='ITALIAN', de='GERMAN', zh='SIMPCHINESE', ja='JAPANESE', ko='KOREAN', ru='RUSSIAN')
S, k = {}, None
for n, l in enumerate(open(D + '/strings.txt', encoding='utf-8'), 1):
    l = l.rstrip('\n')
    if l.startswith('#') or not l.strip(): continue
    m = re.fullmatch(r'\[(\w+)\]', l)
    if m: k = m[1]; assert k not in S, k; S[k] = []
    else: S[k].append(l)
for k, v in S.items():
    assert len(v) == len(L), f'[{k}] tem {len(v)} linhas; precisa de {len(L)}'
    for i, x in enumerate(v): assert set(re.findall(r'\{\w+\}', x)) == set(re.findall(r'\{\w+\}', v[0])), f'[{k}] {L[i]}: marcadores diferentes'
ui = {k: v for k, v in S.items() if k[:2] not in ('w_', 'i_')}
open(R + '/ui-src/strings.js', 'w', encoding='utf-8').write('// Gerado por i18n/build.py\nexport const LANGS = ' + json.dumps(L) + ';\nexport default ' + json.dumps(ui, ensure_ascii=False, indent=0) + ';\n')
nat = [k for k in S if k.startswith('w_')] + ['autostart', 'about', 'plugins', 'language', 'autoLang', 'hello', 'noteOk', 'noteFail', 'noteGone']
c = lambda s: 'L"' + s.replace('"', '\\"') + '"'
open(R + '/src/strings.h', 'w', encoding='utf-8').write('// Gerado por i18n/build.py\n#pragma once\nenum Str { ' + ', '.join('S_' + k.removeprefix('w_') for k in nat) + ', S_COUNT };\nstatic const wchar_t* const LANG_IDS[] = { ' + ', '.join(c(x) for x in L) + ' };\nstatic const wchar_t* const STRS[][S_COUNT] = {\n' + ',\n'.join('  { ' + ', '.join(c(S[k][i]) for k in nat) + ' }' for i in range(len(L))) + '\n};\n')
q = lambda s: s.replace('$', '$$').replace('"', '$\\"')
open(D + '/installer.nsh', 'w', encoding='utf-8-sig').write('; Gerado por i18n/build.py\n' + ''.join(f'LangString {n} ${{LANG_{NS[l]}}} "{q(S[k][i].replace("{name}", "Bruno Silva"))}"\n' for i, l in enumerate(L) for n, k in [('T_REQ', 'i_required'), ('T_RUN', 'i_run'), ('T_AUTO', 'autostart'), ('T_BY', 'by')]))
print(len(S), 'textos em', len(L), 'idiomas')
