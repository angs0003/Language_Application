package io.github.angs0003.languagesteps;

import android.app.Activity;
import android.app.AlertDialog;
import android.content.ActivityNotFoundException;
import android.content.Context;
import android.content.Intent;
import android.media.AudioManager;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.speech.tts.TextToSpeech;
import android.speech.tts.UtteranceProgressListener;
import android.speech.tts.Voice;
import android.view.MotionEvent;
import android.widget.Toast;

import java.util.Set;

/**
 * Speaks one phrase with the phone's own voice, over the home screen, and closes. It is invisible unless the phone has no offline voice.
 * A widget cannot speak by itself, and this is the smallest thing Android allows that can.
 */
public class SpeakActivity extends Activity implements TextToSpeech.OnInitListener {
    static final String TEXT = "text", LANG = "lang", LINE = "line";
    private TextToSpeech tts;
    private String text, lang;

    @Override
    protected void onCreate(Bundle state) {
        super.onCreate(state);
        text = getIntent().getStringExtra(TEXT);
        lang = getIntent().getStringExtra(LANG);
        if (text == null || lang == null) {
            finish();
            return;
        }
        showLine(getIntent().getIntExtra(LINE, -1));
        tts = new TextToSpeech(getApplicationContext(), this);
    }

    /** In Test, the tapped line is now shown in the widget. */
    private void showLine(int line) {
        if (line < 0) return;
        Deck deck = DeckStore.load(this);
        if (!deck.test() || !deck.lang().equals(lang) || deck.isOpened(line)) return;
        deck.open(line);
        DeckStore.save(this, deck);
        PhraseWidget.updateAll(this, false);
    }

    @Override
    public void onInit(int status) {
        // Always later: with no speech engine this is called inside the constructor, before the field tts has a value.
        new Handler(Looper.getMainLooper()).post(() -> speak(status));
    }

    private void speak(int status) {
        if (isFinishing() || isDestroyed() || tts == null) return;
        if (status != TextToSpeech.SUCCESS || !chooseVoice()) {
            noVoice();
            return;
        }
        AudioManager audio = (AudioManager) getSystemService(Context.AUDIO_SERVICE);
        if (audio.getStreamVolume(AudioManager.STREAM_MUSIC) == 0) {
            Toast.makeText(this, R.string.volume_zero, Toast.LENGTH_LONG).show();
        }
        tts.setSpeechRate(0.9f);
        tts.setOnUtteranceProgressListener(new UtteranceProgressListener() {
            @Override public void onStart(String id) { }
            @Override public void onDone(String id) { finish(); }
            @Override public void onError(String id) { finish(); }
        });
        if (tts.speak(text, TextToSpeech.QUEUE_FLUSH, null, "phrase") != TextToSpeech.SUCCESS) noVoice();
    }

    private boolean chooseVoice() {
        Voice best = null;
        int bestScore = 0;
        try {
            Set<Voice> voices = tts.getVoices();
            // Some speech engines list no voices; then ask for the language itself.
            if (voices == null || voices.isEmpty()) return tts.setLanguage(Voices.locale(lang)) >= TextToSpeech.LANG_COUNTRY_AVAILABLE;
            for (Voice v : voices) {
                int score = Voices.score(lang, v.getLocale(), v.isNetworkConnectionRequired(), v.getFeatures());
                if (score > bestScore) {
                    best = v;
                    bestScore = score;
                }
            }
        } catch (RuntimeException e) {
            return false; // some speech engines fail instead of returning no voices
        }
        return best != null && tts.setVoice(best) == TextToSpeech.SUCCESS;
    }

    private void noVoice() {
        String language = getString("zh".equals(lang) ? R.string.chinese : R.string.japanese);
        new AlertDialog.Builder(this, android.R.style.Theme_DeviceDefault_Dialog_Alert)
                .setTitle(getString(R.string.no_voice_title, language))
                .setMessage(getString(R.string.no_voice_message, language))
                .setPositiveButton(R.string.install_voice, (d, w) -> {
                    openVoiceSettings(this);
                    finish();
                })
                .setNegativeButton(R.string.close, (d, w) -> finish())
                .setOnCancelListener(d -> finish())
                .show();
    }

    static void openVoiceSettings(Context context) {
        for (String action : new String[]{TextToSpeech.Engine.ACTION_INSTALL_TTS_DATA, "com.android.settings.TTS_SETTINGS"}) {
            try {
                context.startActivity(new Intent(action).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK));
                return;
            } catch (ActivityNotFoundException | SecurityException e) {
                // try the next one
            }
        }
        Toast.makeText(context, R.string.no_voice_settings, Toast.LENGTH_LONG).show();
    }

    /** A tap on the invisible screen closes it, so it can never stay in the way. */
    @Override
    public boolean onTouchEvent(MotionEvent event) {
        finish();
        return true;
    }

    @Override
    protected void onStop() {
        super.onStop();
        if (!isChangingConfigurations()) finish();
    }

    @Override
    protected void onDestroy() {
        if (tts != null) tts.shutdown();
        tts = null;
        super.onDestroy();
    }
}
