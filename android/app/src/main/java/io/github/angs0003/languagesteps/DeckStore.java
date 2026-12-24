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
    private static List<Situation> zh, ja;

    private DeckStore() { }

    public static synchronized Deck load(Context context) {
        if (zh == null) readPhrases(context);
        SharedPreferences p = context.getSharedPreferences(PREFS, Context.MODE_PRIVATE);
        return new Deck(zh, ja, p.getString("lang", "zh"), p.getInt("zh", 0), p.getInt("ja", 0),
                p.getBoolean("test", false), p.getInt("opened", 0));
    }

    public static void save(Context context, Deck deck) {
        context.getSharedPreferences(PREFS, Context.MODE_PRIVATE).edit()
                .putString("lang", deck.lang())
                .putInt("zh", deck.zhIndex())
                .putInt("ja", deck.jaIndex())
                .putBoolean("test", deck.test())
                .putInt("opened", deck.opened())
                .commit();
    }

    private static void readPhrases(Context context) {
        try (InputStream in = context.getAssets().open("phrases.json")) {
            ByteArrayOutputStream out = new ByteArrayOutputStream();
            byte[] buffer = new byte[8192];
            for (int n = in.read(buffer); n > 0; n = in.read(buffer)) out.write(buffer, 0, n);
            JSONObject all = new JSONObject(new String(out.toByteArray(), StandardCharsets.UTF_8));
            ja = list(all.getJSONArray("ja"));
            zh = list(all.getJSONArray("zh"));
        } catch (IOException | JSONException e) {
            throw new IllegalStateException("The phrases in the app cannot be read", e);
        }
    }

    private static List<Situation> list(JSONArray a) throws JSONException {
        List<Situation> out = new ArrayList<>(a.length());
        for (int i = 0; i < a.length(); i++) {
            JSONObject situation = a.getJSONObject(i);
            JSONArray array = situation.getJSONArray("lines");
            List<Phrase> lines = new ArrayList<>(array.length());
            for (int j = 0; j < array.length(); j++) {
                JSONObject o = array.getJSONObject(j);
                lines.add(new Phrase(o.getString("t"), o.getString("r"), o.getString("e"), o.getBoolean("h")));
            }
            out.add(new Situation(situation.getString("name"), lines));
        }
        return out;
    }
}
