package io.github.angs0003.languagesteps;

import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertFalse;
import static org.junit.Assert.assertTrue;

import org.junit.Test;

import java.util.Arrays;
import java.util.Collections;
import java.util.List;
import java.util.Locale;

public class DeckTest {
    private static final List<Phrase> JA = Arrays.asList(p("a"), p("b"), p("c"));
    private static final List<Phrase> ZH = Arrays.asList(p("x"), p("y"));

    private static Phrase p(String t) {
        return new Phrase("Arrival", t, t, t);
    }

    private static Deck deck() {
        return new Deck(JA, ZH, "ja", 0, 0, false);
    }

    @Test
    public void nextAndBackGoRoundTheList() {
        Deck d = deck();
        d.back();
        assertEquals("c", d.current().text);
        d.next();
        assertEquals("a", d.current().text);
    }

    @Test
    public void theMeaningIsHiddenAgainOnEveryNewPhrase() {
        Deck d = deck();
        assertFalse(d.revealed());
        d.reveal();
        assertTrue(d.revealed());
        d.next();
        assertFalse(d.revealed());
        d.reveal();
        d.back();
        assertFalse(d.revealed());
    }

    @Test
    public void eachLanguageKeepsItsPlace() {
        Deck d = deck();
        d.next();
        d.switchLanguage();
        assertEquals("zh", d.lang());
        assertEquals("x", d.current().text);
        assertEquals(2, d.size());
        d.next();
        d.switchLanguage();
        assertEquals("b", d.current().text);
        d.switchLanguage();
        assertEquals("y", d.current().text);
    }

    @Test
    public void aSavedPlaceThatNoLongerExistsIsStillValid() {
        Deck d = new Deck(JA, ZH, "unknown", 7, -1, false);
        assertEquals("ja", d.lang());
        assertEquals("b", d.current().text);
        assertEquals(1, d.zhIndex());
    }

    @Test
    public void onlyOfflineVoicesOfTheRightLanguageAreUsed() {
        assertEquals(2, Voices.score("ja", Locale.JAPAN, false, null));
        assertEquals(0, Voices.score("ja", Locale.JAPAN, true, null));
        assertEquals(0, Voices.score("ja", Locale.JAPAN, false, Collections.singleton("notInstalled")));
        assertEquals(0, Voices.score("ja", Locale.US, false, null));
        assertEquals(2, Voices.score("zh", Locale.SIMPLIFIED_CHINESE, false, null));
        assertEquals(2, Voices.score("zh", new Locale("cmn", "CHN"), false, null));
        assertEquals(0, Voices.score("zh", new Locale("zh", "HK"), false, null));
        assertEquals(0, Voices.score("zh", Locale.TAIWAN, false, null));
    }
}
