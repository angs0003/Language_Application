package io.github.angs0003.languagesteps;

import android.app.PendingIntent;
import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.util.SizeF;
import android.view.View;
import android.widget.RemoteViews;

import java.util.Map;

/**
 * The home screen widget: one phrase, with Back, Listen and Meaning or Next. Nothing moves on its own.
 * It can be resized. From LARGE_DP wide and high it uses larger text and buttons.
 */
public class PhraseWidget extends AppWidgetProvider {
    static final String NEXT = "io.github.angs0003.languagesteps.NEXT";
    static final String BACK = "io.github.angs0003.languagesteps.BACK";
    static final String REVEAL = "io.github.angs0003.languagesteps.REVEAL";
    static final String SWITCH = "io.github.angs0003.languagesteps.SWITCH";

    static final int LARGE_DP = 360;

    @Override
    public void onReceive(Context context, Intent intent) {
        String action = intent.getAction();
        if (NEXT.equals(action) || BACK.equals(action) || REVEAL.equals(action) || SWITCH.equals(action)) {
            Deck deck = DeckStore.load(context);
            if (NEXT.equals(action)) deck.next();
            else if (BACK.equals(action)) deck.back();
            else if (REVEAL.equals(action)) deck.reveal();
            else deck.switchLanguage();
            DeckStore.save(context, deck);
            updateAll(context);
        } else {
            super.onReceive(context, intent);
        }
    }

    @Override
    public void onUpdate(Context context, AppWidgetManager manager, int[] ids) {
        Deck deck = DeckStore.load(context);
        for (int id : ids) manager.updateAppWidget(id, forSize(context, deck, manager.getAppWidgetOptions(id)));
    }

    @Override
    public void onAppWidgetOptionsChanged(Context context, AppWidgetManager manager, int id, Bundle options) {
        manager.updateAppWidget(id, forSize(context, DeckStore.load(context), options));
    }

    static void updateAll(Context context) {
        AppWidgetManager manager = AppWidgetManager.getInstance(context);
        int[] ids = manager.getAppWidgetIds(new ComponentName(context, PhraseWidget.class));
        for (int id : ids) manager.updateAppWidget(id, forSize(context, DeckStore.load(context), manager.getAppWidgetOptions(id)));
    }

    static int layoutFor(int widthDp, int heightDp) {
        return widthDp >= LARGE_DP && heightDp >= LARGE_DP ? R.layout.widget_large : R.layout.widget;
    }

    /** Android 12 and later chooses by the real size. Earlier versions report one size for portrait and one for landscape. */
    private static RemoteViews forSize(Context context, Deck deck, Bundle options) {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
            return new RemoteViews(Map.of(
                    new SizeF(250, 250), views(context, deck, R.layout.widget),
                    new SizeF(LARGE_DP, LARGE_DP), views(context, deck, R.layout.widget_large)));
        }
        int portrait = layoutFor(options.getInt(AppWidgetManager.OPTION_APPWIDGET_MIN_WIDTH),
                options.getInt(AppWidgetManager.OPTION_APPWIDGET_MAX_HEIGHT));
        int landscape = layoutFor(options.getInt(AppWidgetManager.OPTION_APPWIDGET_MAX_WIDTH),
                options.getInt(AppWidgetManager.OPTION_APPWIDGET_MIN_HEIGHT));
        return new RemoteViews(views(context, deck, landscape), views(context, deck, portrait));
    }

    static RemoteViews views(Context context, Deck deck, int layout) {
        RemoteViews v = new RemoteViews(context.getPackageName(), layout);
        Phrase p = deck.current();
        boolean zh = "zh".equals(deck.lang());
        String language = context.getString(zh ? R.string.chinese : R.string.japanese);

        v.setTextViewText(R.id.place, context.getString(R.string.place, language, p.situation, deck.index() + 1, deck.size()));
        v.setTextViewText(R.id.switch_language, context.getString(zh ? R.string.to_japanese : R.string.to_chinese));
        v.setTextViewText(R.id.phrase, p.text);
        v.setTextViewText(R.id.reading, p.reading);
        v.setTextViewText(R.id.meaning, p.english);
        v.setViewVisibility(R.id.meaning, deck.revealed() ? View.VISIBLE : View.GONE);
        v.setTextViewText(R.id.main_action, context.getString(deck.revealed() ? R.string.next : R.string.meaning));
        v.setInt(R.id.main_action, "setBackgroundResource", zh ? R.drawable.button_zh : R.drawable.button_ja);

        v.setOnClickPendingIntent(R.id.switch_language, send(context, SWITCH));
        v.setOnClickPendingIntent(R.id.back, send(context, BACK));
        v.setOnClickPendingIntent(R.id.main_action, send(context, deck.revealed() ? NEXT : REVEAL));
        v.setOnClickPendingIntent(R.id.body, send(context, REVEAL));
        v.setOnClickPendingIntent(R.id.listen, listen(context, p.text, deck.lang()));
        return v;
    }

    private static PendingIntent send(Context context, String action) {
        Intent intent = new Intent(context, PhraseWidget.class).setAction(action);
        return PendingIntent.getBroadcast(context, 0, intent, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
    }

    private static PendingIntent listen(Context context, String text, String lang) {
        Intent intent = new Intent(context, SpeakActivity.class)
                .setData(Uri.fromParts("phrase", lang + ":" + text, null))
                .putExtra(SpeakActivity.TEXT, text)
                .putExtra(SpeakActivity.LANG, lang)
                .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TASK);
        return PendingIntent.getActivity(context, 0, intent, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
    }
}
