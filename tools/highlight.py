#!/usr/bin/python3 -I
"""Re-colour the code blocks of a built site with Pygments (an optional extra: tools/publish.dksh goes on without it if this fails).

    tools/highlight.py SITE_DIR

For every <pre><code class="LANG"> in SITE_DIR/**/*.html whose LANG has a Pygments lexer (the table LEXERS below), the block's text is
lexed again and written back with <span class="...">, using the class names the style sheet colours (keyword, string, comment, number,
function, operator, property, type). A block is only replaced when its text comes out exactly as it went in; otherwise it stays as zine wrote it.
The dksh lexer comes from the dksh project (DKSH_LEXER=path, or one of the paths in DKSH_LEXER_PATHS); without it dksh blocks are left plain.
Exit status: 0 always when it could run at all, 1 when Pygments or the folder is missing (the caller treats that as "skipped").
"""
import html
import importlib.util
import os
import re
import sys

try:
    from pygments.lexers import get_lexer_by_name
    from pygments import token as T
except ImportError:
    print("highlight: Pygments is not installed; code blocks keep zine's colours", file=sys.stderr)
    sys.exit(1)

if len(sys.argv) != 2 or not os.path.isdir(sys.argv[1]):
    print("usage: tools/highlight.py SITE_DIR", file=sys.stderr)
    sys.exit(1)
site = sys.argv[1]
here = os.path.dirname(os.path.abspath(__file__))

# the language names used in the markdown fences -> Pygments lexer names
LEXERS = {"sh": "bash", "bash": "bash", "shell": "bash", "powershell": "powershell", "toml": "toml", "ini": "ini",
          "zig": "zig", "c": "c", "cpp": "cpp", "python": "python", "json": "json", "yaml": "yaml", "diff": "diff", "make": "make",
          "console": "console"}
DKSH_LEXER_PATHS = [os.path.join(here, "lexers", "dksh_lexer.py"), "/usr/share/dksh/syntax/pygments/dksh_lexer.py"]


def load_dksh():
    for p in ([os.environ["DKSH_LEXER"]] if os.environ.get("DKSH_LEXER") else []) + DKSH_LEXER_PATHS:
        if not os.path.isfile(p):
            continue
        try:
            spec = importlib.util.spec_from_file_location("dksh_lexer", p)
            mod = importlib.util.module_from_spec(spec)
            spec.loader.exec_module(mod)
            print(f"highlight: dksh lexer from {p}")
            return mod.DkshLexer()
        except Exception as e:  # a broken lexer must not stop the site
            print(f"highlight: the dksh lexer at {p} did not load ({e}); dksh blocks stay plain", file=sys.stderr)
    return None


lexers = {}
for fence, name in LEXERS.items():
    try:
        lexers[fence] = get_lexer_by_name(name)
    except Exception:
        pass
dk = load_dksh()
if dk is not None:
    lexers["dksh"] = dk

# Pygments token types (most specific first) -> the style sheet's class names; None = no span
CLASSES = [
    (T.Comment, "comment"), (T.String, "string"), (T.Number, "number"),
    (T.Keyword.Type, "type"), (T.Keyword, "keyword"), (T.Name.Builtin, "function"), (T.Name.Function, "function"),
    (T.Name.Class, "type"), (T.Name.Namespace, "type"), (T.Name.Constant, "keyword"),
    (T.Name.Variable, "property"), (T.Name.Attribute, "property"), (T.Name.Tag, "keyword"),
    (T.Operator, "operator"), (T.Generic.Heading, "keyword"), (T.Generic.Subheading, "keyword"),
    (T.Generic.Deleted, "comment"), (T.Generic.Inserted, "string"),
]


def klass(tt):
    for base, c in CLASSES:
        if tt in base:
            return c
    return None


def render(lexer, text):
    out = []
    for tt, val in lexer.get_tokens(text):
        e = html.escape(val, quote=False)
        c = klass(tt)
        out.append(f'<span class="{c}">{e}</span>' if c and val.strip() else e)
    return "".join(out)


BLOCK = re.compile(r'<pre><code class="([a-z0-9+_-]+)">(.*?)</code></pre>', re.S)
TAGS = re.compile(r"<[^>]+>")
done = skipped = files = 0


def one(m):
    global done, skipped
    lang, body = m.group(1), m.group(2)
    lexer = lexers.get(lang)
    if lexer is None:
        return m.group(0)
    text = html.unescape(TAGS.sub("", body))
    try:
        new = render(lexer, text)
    except Exception:
        skipped += 1
        return m.group(0)
    # nothing may be lost or added: the text of the new block must be the old one's (Pygments adds a final newline)
    if html.unescape(TAGS.sub("", new)).rstrip("\n") != text.rstrip("\n"):
        skipped += 1
        return m.group(0)
    done += 1
    return f'<pre><code class="{lang}">{new.rstrip(chr(10))}</code></pre>'


for root, _dirs, names in os.walk(site):
    for n in names:
        if not n.endswith(".html"):
            continue
        p = os.path.join(root, n)
        s = open(p, encoding="utf-8").read()
        if "<pre><code" not in s:
            continue
        t = BLOCK.sub(one, s)
        if t != s:
            open(p, "w", encoding="utf-8").write(t)
            files += 1
print(f"highlight: {done} blocks re-coloured in {files} files, {skipped} left as zine wrote them")
