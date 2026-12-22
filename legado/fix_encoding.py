"""Fix mojibake in all .tsx/.ts files. Run from project root."""
import os

# Mojibake -> correct Unicode
# These are UTF-8 bytes misread as Latin-1
REPLACEMENTS = [
    # 2-byte UTF-8 sequences for accented letters
    ("Ã©", "é"),  # e
    ("Ã³", "ó"),  # o
    ("Ã­", "í"),  # i
    ("Ã¡", "á"),  # a
    ("Ã£", "ã"),  # a~
    ("Ã§", "ç"),  # c cedilla
    ("Ãµ", "õ"),  # o~
    ("Ãª", "ê"),  # e circ
    ("Ã¢", "â"),  # a circ
    ("Ã¨", "è"),  # e grave
    ("Ãº", "ú"),  # u
    ("Ã ", "à"),  # a grave
    ("Ã‰", "É"),  # E acute
    # Capital accented - Ã" = 0xc3 0x93
    ("Ã“", "Ó"),  # O acute - but Ã" in latin1 is 0xc3 0x94 which is Ô not Ó
    # Let's handle common word-level replacements directly
]

# Word/phrase level replacements - safest approach
WORD_REPLACEMENTS = [
    # Common Portuguese words that appear broken
    ("Ã©pica", "épica"),
    ("Épica", "Épica"),
    ("LendÃ¡ria", "Lendária"),
    ("LendÃ¡rias", "Lendárias"),
    ("CampeÃ£o", "Campeão"),
    ("mÃ©dia", "média"),
    ("mÃ©dio", "médio"),
    ("anÃ¡lise", "análise"),
    ("estatÃ­sti", "estatísti"),
    ("distribuiÃ§Ã£o", "distribuição"),
    ("nÃ­vel", "nível"),
    ("nÃ­veis", "níveis"),
    ("trofÃ©us", "troféus"),
    ("perÃ­odo", "período"),
    ("Ãºltimo", "último"),
    ("Ãºltima", "última"),
    ("nÃºmero", "número"),
    ("sÃ©rie", "série"),
    ("prÃ³ximo", "próximo"),
    ("prÃ³xima", "próxima"),
    ("tÃ©cni", "técni"),
    ("sÃ£o", "são"),
    ("nÃ£o", "não"),
    ("entÃ£o", "então"),
    ("tambÃ©m", "também"),
    ("alÃ©m", "além"),
    ("vocÃª", "você"),
    ("vitÃ³ria", "vitória"),
    ("coleiÃ§Ã£o", "coleição"),
    ("seleÃ§Ã£o", "seleção"),
    ("evoluÃ§Ã£o", "evolução"),
    ("atualizaÃ§Ã£o", "atualização"),
    ("apariÃ§Ãµes", "aparições"),
    ("opÃ§Ãµes", "opções"),
    ("opÃ§Ã£o", "opção"),
    # Symbols
    ("â€“", "—"),   # em dash
    ("â€˜", "‘"),   # left single quote
    ("Â·", "·"),         # middle dot
    ("Â°", "°"),         # degree
    ("Â ", " "),              # non-breaking space
    ("â˜…", "★"),   # star
    ("â€¢", "•"),   # bullet
    ("â€¦", "…"),   # ellipsis
    ("â–²", "▲"),   # up triangle
    ("â–¼", "▼"),   # down triangle
]


def fix_file_by_reencode(filepath):
    """
    The real fix: read file as utf-8, encode back to latin-1,
    then decode as utf-8. This reverses the mojibake.
    Only works if ALL content is mojibake - skip if mixed.
    """
    with open(filepath, 'r', encoding='utf-8') as f:
        content = f.read()

    # Check if file likely has mojibake
    has_mojibake = any(seq in content for seq in [
        "Ã©", "Ã£", "Ã§", "Ãµ", "Ã­", "Ã¡", "Ãº",
        "â€", "Â·", "â†'", "â–²", "â–¼",
    ])

    if not has_mojibake:
        return False

    # Try the re-encode trick on the mojibake portions
    # Since JSX files mix ASCII (tags, logic) with text content,
    # we do string-level replacements instead of full re-encode
    original = content

    # Apply known replacements - build the full list from byte patterns
    # Ã + next char = UTF-8 2-byte sequence read as latin-1
    replacements = build_replacements()
    for bad, good in replacements:
        if bad in content:
            content = content.replace(bad, good)

    if content != original:
        with open(filepath, 'w', encoding='utf-8', newline='\n') as f:
            f.write(content)
        return True
    return False


def build_replacements():
    """Build replacement table by encoding correct UTF-8 chars as latin-1 mojibake."""
    chars = (
        "éóíáãçõêâèúàÉÓÍÀÇúüäö"
        "ÉÓÃÀÇúüäö"
        "éóíáãçõêâèúà"
        "ÉÓÍÀÇúüäö"
        "—–‘’“”"  # dashes and quotes
        "·° "  # middle dot, degree, nbsp
        "★•…"  # star, bullet, ellipsis
        "▲▼►"  # triangles
        "→←↓↑↔"  # arrows
    )
    result = []
    seen = set()
    for ch in chars:
        try:
            bad = ch.encode('utf-8').decode('latin-1')
            if bad != ch and bad not in seen:
                seen.add(bad)
                result.append((bad, ch))
        except (UnicodeEncodeError, UnicodeDecodeError):
            pass
    # Sort longest first to avoid partial replacements
    result.sort(key=lambda x: len(x[0]), reverse=True)
    return result


def main():
    base = os.path.dirname(os.path.abspath(__file__))
    src_dir = os.path.join(base, 'frontend', 'src')
    fixed = []

    repls = build_replacements()
    print(f"Built {len(repls)} replacement rules")
    # Show a few
    for bad, good in repls[:5]:
        print(f"  {repr(bad)} -> {repr(good)}")

    for root, dirs, files in os.walk(src_dir):
        dirs[:] = [d for d in dirs if d not in ('node_modules', '.git')]
        for fname in files:
            if fname.endswith(('.tsx', '.ts', '.css')):
                fpath = os.path.join(root, fname)
                try:
                    with open(fpath, 'r', encoding='utf-8') as f:
                        content = f.read()
                    original = content
                    for bad, good in repls:
                        content = content.replace(bad, good)
                    if content != original:
                        with open(fpath, 'w', encoding='utf-8', newline='\n') as f:
                            f.write(content)
                        rel = os.path.relpath(fpath, src_dir)
                        fixed.append(rel)
                        print(f"  Fixed: {rel}")
                except Exception as e:
                    print(f"  ERROR {fpath}: {e}")

    print(f"\nDone. Fixed {len(fixed)} files.")


if __name__ == '__main__':
    main()
