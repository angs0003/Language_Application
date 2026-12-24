package io.github.angs0003.languagesteps;

import java.util.List;

/** What the widget shows: the language, the place in that language's phrase list, and whether the meaning is visible. No Android code, so it has unit tests. */
public final class Deck {
    private final List<Phrase> ja, zh;
    private String lang;
    private int jaIndex, zhIndex;
    private boolean revealed;

    public Deck(List<Phrase> ja, List<Phrase> zh, String lang, int jaIndex, int zhIndex, boolean revealed) {
        this.ja = ja;
        this.zh = zh;
        this.lang = "zh".equals(lang) ? "zh" : "ja";
        this.jaIndex = wrap(jaIndex, ja.size());
        this.zhIndex = wrap(zhIndex, zh.size());
        this.revealed = revealed;
    }

    private static int wrap(int i, int size) {
        return ((i % size) + size) % size;
    }

    private List<Phrase> list() {
        return "zh".equals(lang) ? zh : ja;
    }

    public String lang() { return lang; }
    public int index() { return "zh".equals(lang) ? zhIndex : jaIndex; }
    public int jaIndex() { return jaIndex; }
    public int zhIndex() { return zhIndex; }
    public int size() { return list().size(); }
    public boolean revealed() { return revealed; }
    public Phrase current() { return list().get(index()); }

    public void reveal() { revealed = true; }

    public void next() { move(1); }

    public void back() { move(-1); }

    private void move(int step) {
        if ("zh".equals(lang)) zhIndex = wrap(zhIndex + step, zh.size());
        else jaIndex = wrap(jaIndex + step, ja.size());
        revealed = false;
    }

    /** Each language keeps its own place. */
    public void switchLanguage() {
        lang = "zh".equals(lang) ? "ja" : "zh";
        revealed = false;
    }
}
