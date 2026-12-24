package io.github.angs0003.languagesteps;

import java.util.ArrayList;
import java.util.List;

/**
 * What the widget shows: the language, the situation of each language, whether Test is on, and which lines Test has opened.
 * No Android code, so it has unit tests. Chinese is the first language, because that part of the trip comes first.
 */
public final class Deck {
    private final List<Situation> zh, ja;
    private String lang;
    private int zhIndex, jaIndex;
    private boolean test;
    private int opened; // one bit for each line of the current situation

    public Deck(List<Situation> zh, List<Situation> ja, String lang, int zhIndex, int jaIndex, boolean test, int opened) {
        this.zh = zh;
        this.ja = ja;
        this.lang = "ja".equals(lang) ? "ja" : "zh";
        this.zhIndex = wrap(zhIndex, zh.size());
        this.jaIndex = wrap(jaIndex, ja.size());
        this.test = test;
        this.opened = opened;
    }

    private static int wrap(int i, int size) {
        return ((i % size) + size) % size;
    }

    private List<Situation> situations() {
        return "ja".equals(lang) ? ja : zh;
    }

    public String lang() { return lang; }
    public int index() { return "ja".equals(lang) ? jaIndex : zhIndex; }
    public int zhIndex() { return zhIndex; }
    public int jaIndex() { return jaIndex; }
    public int count() { return situations().size(); }
    public boolean test() { return test; }
    public int opened() { return opened; }
    public Situation situation() { return situations().get(index()); }

    /** The lines on the widget. Test asks only for the lines you say. */
    public List<Phrase> lines() {
        if (!test) return situation().lines;
        List<Phrase> say = new ArrayList<>();
        for (Phrase p : situation().lines) if (!p.hear) say.add(p);
        return say;
    }

    public boolean isOpened(int line) {
        return (opened & (1 << line)) != 0;
    }

    public void open(int line) {
        if (line >= 0 && line < 32) opened |= 1 << line;
    }

    public void next() { move(1); }

    public void back() { move(-1); }

    private void move(int step) {
        if ("ja".equals(lang)) jaIndex = wrap(jaIndex + step, ja.size());
        else zhIndex = wrap(zhIndex + step, zh.size());
        opened = 0;
    }

    /** Each language keeps its own situation. */
    public void switchLanguage() {
        lang = "ja".equals(lang) ? "zh" : "ja";
        opened = 0;
    }

    /** Starting Test again hides every line again. */
    public void toggleTest() {
        test = !test;
        opened = 0;
    }
}
