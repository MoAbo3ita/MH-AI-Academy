"""بيحط بصمة محتوى كل ملف js/css جنب اسمه في الصفحات (style.css?v=ab12cd34).
المتصفح بيحفظ الملف سنة كاملة، ولما الملف يتغيّر البصمة بتتغيّر فيحمّل الجديد علطول.
شغّله قبل كل commit فيه تعديل على public/:   python tools/version.py        (--check للتأكد بس)"""
import hashlib, re, sys
from pathlib import Path

PUBLIC = Path(__file__).resolve().parent.parent / 'public'


def digest(name):   # من غير \r: عشان ويندوز ولينكس يطلعوا نفس البصمة
    return hashlib.md5((PUBLIC / name).read_bytes().replace(b'\r\n', b'\n')).hexdigest()[:8]


stale = []
for page in sorted(PUBLIC.glob('*.html')):
    old = page.read_text(encoding='utf-8')
    new = re.sub(r'((?:src|href)="/?)([\w-]+\.(?:js|css))(?:\?v=\w+)?"', lambda m: f'{m[1]}{m[2]}?v={digest(m[2])}"', old)
    if new != old:
        stale.append(page.name)
        if '--check' not in sys.argv:
            page.write_text(new, encoding='utf-8', newline='\n')
print('changed:', ', '.join(stale) or 'none')
sys.exit('--check' in sys.argv and bool(stale))
