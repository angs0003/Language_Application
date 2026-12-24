package io.github.angs0003.languagesteps;

import java.util.List;

/** One travel situation, for example Eating: the lines you say first, then the lines you will hear. */
public final class Situation {
    public final String name;
    public final List<Phrase> lines;

    public Situation(String name, List<Phrase> lines) {
        this.name = name;
        this.lines = lines;
    }
}
