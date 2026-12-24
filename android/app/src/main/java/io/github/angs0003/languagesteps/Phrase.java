package io.github.angs0003.languagesteps;

/** One travel phrase: situation title, text in characters, reading (romaji or pinyin), English meaning. */
public final class Phrase {
    public final String situation, text, reading, english;

    public Phrase(String situation, String text, String reading, String english) {
        this.situation = situation;
        this.text = text;
        this.reading = reading;
        this.english = english;
    }
}
