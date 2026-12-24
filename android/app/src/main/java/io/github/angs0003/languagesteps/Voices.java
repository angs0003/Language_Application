package io.github.angs0003.languagesteps;

import java.util.Arrays;
import java.util.List;
import java.util.Locale;
import java.util.Set;

/** Which of the phone's text-to-speech voices can speak a language without internet. No Android code, so it has unit tests. */
public final class Voices {
    private Voices() { }

    public static Locale locale(String lang) {
        return "zh".equals(lang) ? Locale.SIMPLIFIED_CHINESE : Locale.JAPAN;
    }

    /**
     * A score for one voice: 0 means it cannot be used offline for this language. A higher score is better.
     * The country must match for Chinese, because a Hong Kong or Taiwan voice does not speak the Mandarin of the app in the same way.
     */
    public static int score(String lang, Locale voice, boolean needsNetwork, Set<String> features) {
        Locale wanted = locale(lang);
        if (voice == null || needsNetwork) return 0;
        if (features != null && features.contains("notInstalled")) return 0;
        // Speech engines write the language as two or three letters.
        List<String> names = "zh".equals(lang) ? Arrays.asList("zh", "zho", "cmn") : Arrays.asList("ja", "jpn");
        if (!names.contains(voice.getLanguage())) return 0;
        if (wanted.getCountry().equals(voice.getCountry()) || "CHN".equals(voice.getCountry()) || "JPN".equals(voice.getCountry())) return 2;
        return "zh".equals(lang) && !voice.getCountry().isEmpty() ? 0 : 1;
    }
}
