package io.github.angs0003.languagesteps;

import android.content.Context;
import android.content.SharedPreferences;

import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.List;

/** Reads the phrases that are packed into the app and keeps the widget's place on the phone. */
public final class DeckStore {
    static final String PREFS = "widget";
    private static List<Phrase> ja, zh;

    private DeckStore() { }

    public static synchronized Deck load(Context context) {
        if (ja == null) readPhrases(context);
        SharedPreferences p = context.getSharedPreferences(PREFS, Context.MODE_PRIVATE);
        return new Deck(ja, zh, p.getString("lang", "ja"), p.getInt("ja", 0), p.getInt("zh", 0), p.getBoolean("revealed", false));
    }

    public static void save(Context context, Deck deck) {
        context.getSharedPreferences(PREFS, Context.MODE_PRIVATE).edit()
                .putString("lang", deck.lang())
                .putInt("ja", deck.jaIndex())
                .putInt("zh", deck.zhIndex())
                .putBoolean("revealed", deck.revealed())
                .commit();
    }

    private static void readPhrases(Context context) {
        try (InputStream in = context.getAssets().open("phrases.json")) {
            ByteArrayOutputStream out = new ByteArrayOutputStream();
            byte[] buffer = new byte[8192];
            for (int n = in.read(buffer); n > 0; n = in.read(buffer)) out.write(buffer, 0, n);
            JSONObject all = new JSONObject(new String(out.toByteArray(), StandardCharsets.UTF_8));
            zh = list(all.getJSONArray("zh"));
            ja = list(all.getJSONArray("ja"));
        } catch (IOException | JSONException e) {
            throw new IllegalStateException("The phrases in the app cannot be read", e);
        }
    }

    private static List<Phrase> list(JSONArray a) throws JSONException {
        List<Phrase> out = new ArrayList<>(a.length());
        for (int i = 0; i < a.length(); i++) {
            JSONObject o = a.getJSONObject(i);
            out.add(new Phrase(o.getString("s"), o.getString("t"), o.getString("r"), o.getString("e")));
        }
        return out;
    }
}
