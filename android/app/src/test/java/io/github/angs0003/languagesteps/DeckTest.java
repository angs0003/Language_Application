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
    private static Situation s(String name) {
        return new Situation(name, Arrays.asList(new Phrase(name + " say", "r", "e", false), new Phrase(name + " hear", "r", "e", true)));
    }

    private static final List<Situation> ZH = Arrays.asList(s("a"), s("b"), s("c"));
    private static final List<Situation> JA = Arrays.asList(s("x"), s("y"));

    private static Deck deck() {
        return new Deck(ZH, JA, null, 0, 0, false, 0);
    }

    @Test
    public void chineseIsFirstAndTheArrowsGoRound() {
        Deck d = deck();
        assertEquals("zh", d.lang());
        d.back();
        assertEquals("c", d.situation().name);
        d.next();
        assertEquals("a", d.situation().name);
    }

    @Test
    public void eachLanguageKeepsItsSituation() {
        Deck d = deck();
        d.next();
        d.switchLanguage();
        assertEquals("x", d.situation().name);
        d.next();
        d.switchLanguage();
        assertEquals("b", d.situation().name);
        d.switchLanguage();
        assertEquals("y", d.situation().name);
    }

    @Test
    public void testShowsOnlyTheLinesYouSayAndHidesThemAgain() {
        Deck d = deck();
        assertEquals(2, d.lines().size());
        d.toggleTest();
        assertEquals(1, d.lines().size());
        assertFalse(d.isOpened(0));
        d.open(0);
        assertTrue(d.isOpened(0));
        d.next();
        assertFalse(d.isOpened(0));
        d.open(0);
        d.toggleTest();
        d.toggleTest();
        assertFalse(d.isOpened(0));
    }

    @Test
    public void aSavedPlaceThatNoLongerExistsIsStillValid() {
        Deck d = new Deck(ZH, JA, "unknown", 7, -1, false, 0);
        assertEquals("b", d.situation().name);
        assertEquals(1, d.jaIndex());
        d.open(40);
        assertEquals(0, d.opened());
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
