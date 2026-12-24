package io.github.angs0003.languagesteps;

import android.app.Activity;
import android.appwidget.AppWidgetManager;
import android.content.ComponentName;
import android.content.Intent;
import android.os.Bundle;
import android.widget.Toast;

/** The screen behind the app icon: it adds the widget and tests the voices. Daily practice happens in the widget. */
public class MainActivity extends Activity {
    @Override
    protected void onCreate(Bundle state) {
        super.onCreate(state);
        setContentView(R.layout.main);
        findViewById(R.id.add_widget).setOnClickListener(v -> addWidget());
        findViewById(R.id.test_chinese).setOnClickListener(v -> test("zh", "你好"));
        findViewById(R.id.test_japanese).setOnClickListener(v -> test("ja", "こんにちは"));
        findViewById(R.id.voice_settings).setOnClickListener(v -> SpeakActivity.openVoiceSettings(this));
    }

    private void addWidget() {
        AppWidgetManager manager = getSystemService(AppWidgetManager.class);
        boolean asked = manager.isRequestPinAppWidgetSupported()
                && manager.requestPinAppWidget(new ComponentName(this, PhraseWidget.class), null, null);
        if (!asked) Toast.makeText(this, R.string.add_by_hand, Toast.LENGTH_LONG).show();
    }

    private void test(String lang, String text) {
        startActivity(new Intent(this, SpeakActivity.class)
                .putExtra(SpeakActivity.TEXT, text)
                .putExtra(SpeakActivity.LANG, lang)
                .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TASK));
    }
}
