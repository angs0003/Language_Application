package io.github.angs0003.languagesteps;

/** One line of a situation: text in characters, reading (pinyin or romaji), English meaning, and whether it is a line you will hear. */
public final class Phrase {
    public final String text, reading, english;
    public final boolean hear;

    public Phrase(String text, String reading, String english, boolean hear) {
        this.text = text;
        this.reading = reading;
        this.english = english;
        this.hear = hear;
    }
}
