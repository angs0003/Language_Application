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
import android.widget.RemoteViews;

import java.util.Map;

/**
 * The home screen widget: the lines of one travel situation as a list. A tap on a line speaks it.
 * The buttons are at the bottom, near the thumb. Nothing moves on its own. From WIDE_DP the list has two columns.
 */
public class PhraseWidget extends AppWidgetProvider {
    static final String NEXT = "io.github.angs0003.languagesteps.NEXT";
    static final String BACK = "io.github.angs0003.languagesteps.BACK";
    static final String SWITCH = "io.github.angs0003.languagesteps.SWITCH";
    static final String TEST = "io.github.angs0003.languagesteps.TEST";

    static final int WIDE_DP = 560;

    @Override
    public void onReceive(Context context, Intent intent) {
        String action = intent.getAction();
        if (NEXT.equals(action) || BACK.equals(action) || SWITCH.equals(action) || TEST.equals(action)) {
            Deck deck = DeckStore.load(context);
            if (NEXT.equals(action)) deck.next();
            else if (BACK.equals(action)) deck.back();
            else if (SWITCH.equals(action)) deck.switchLanguage();
            else deck.toggleTest();
            DeckStore.save(context, deck);
            updateAll(context, true);
        } else {
            super.onReceive(context, intent);
        }
    }

    @Override
    public void onUpdate(Context context, AppWidgetManager manager, int[] ids) {
        for (int id : ids) update(context, manager, id);
        manager.notifyAppWidgetViewDataChanged(ids, R.id.lines);
    }

    @Override
    public void onAppWidgetOptionsChanged(Context context, AppWidgetManager manager, int id, Bundle options) {
        update(context, manager, id);
    }

    /** toTop: the situation or language changed, so the list starts at its first line again. */
    static void updateAll(Context context, boolean toTop) {
        AppWidgetManager manager = AppWidgetManager.getInstance(context);
        int[] ids = manager.getAppWidgetIds(new ComponentName(context, PhraseWidget.class));
        for (int id : ids) {
            update(context, manager, id);
            if (toTop) {
                RemoteViews top = new RemoteViews(context.getPackageName(), layoutFor(context, manager.getAppWidgetOptions(id)));
                top.setScrollPosition(R.id.lines, 0);
                manager.partiallyUpdateAppWidget(id, top);
            }
        }
        manager.notifyAppWidgetViewDataChanged(ids, R.id.lines);
    }

    private static int layoutFor(Context context, Bundle options) {
        return layoutFor(options.getInt(AppWidgetManager.OPTION_APPWIDGET_MIN_WIDTH));
    }

    static int layoutFor(int widthDp) {
        return widthDp >= WIDE_DP ? R.layout.widget_wide : R.layout.widget;
    }

    /** Android 12 and later chooses by the real size. Earlier versions report one width for portrait and one for landscape. */
    private static void update(Context context, AppWidgetManager manager, int id) {
        Deck deck = DeckStore.load(context);
        RemoteViews views;
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
            views = new RemoteViews(Map.of(
                    new SizeF(300, 180), views(context, deck, id, R.layout.widget),
                    new SizeF(WIDE_DP, 180), views(context, deck, id, R.layout.widget_wide)));
        } else {
            Bundle options = manager.getAppWidgetOptions(id);
            views = new RemoteViews(
                    views(context, deck, id, layoutFor(options.getInt(AppWidgetManager.OPTION_APPWIDGET_MAX_WIDTH))),
                    views(context, deck, id, layoutFor(options.getInt(AppWidgetManager.OPTION_APPWIDGET_MIN_WIDTH))));
        }
        manager.updateAppWidget(id, views);
    }

    static RemoteViews views(Context context, Deck deck, int id, int layout) {
        RemoteViews v = new RemoteViews(context.getPackageName(), layout);
        boolean ja = "ja".equals(deck.lang());
        boolean wide = layout == R.layout.widget_wide;

        v.setTextViewText(R.id.title, context.getString(deck.test() ? R.string.title_test : R.string.title,
                context.getString(ja ? R.string.japanese : R.string.chinese), deck.situation().name, deck.index() + 1, deck.count()));
        v.setTextColor(R.id.title, context.getColor(ja ? R.color.ja : R.color.zh));
        // The language button shows the other language, in its own writing.
        v.setTextViewText(R.id.switch_language, context.getString(ja ? R.string.to_chinese : R.string.to_japanese));
        v.setTextViewText(R.id.test, context.getString(deck.test() ? R.string.stop_test : R.string.test));

        Intent rows = new Intent(context, LinesService.class)
                .putExtra(AppWidgetManager.EXTRA_APPWIDGET_ID, id)
                .putExtra(LinesService.WIDE, wide);
        // Without this, Android treats the intents of both layouts as the same list.
        rows.setData(Uri.parse(rows.toUri(Intent.URI_INTENT_SCHEME)));
        v.setRemoteAdapter(R.id.lines, rows);
        v.setPendingIntentTemplate(R.id.lines, speak(context));

        v.setOnClickPendingIntent(R.id.back, send(context, BACK));
        v.setOnClickPendingIntent(R.id.next, send(context, NEXT));
        v.setOnClickPendingIntent(R.id.switch_language, send(context, SWITCH));
        v.setOnClickPendingIntent(R.id.test, send(context, TEST));
        v.setOnClickPendingIntent(R.id.talk, talk(context, deck));
        return v;
    }

    private static PendingIntent send(Context context, String action) {
        Intent intent = new Intent(context, PhraseWidget.class).setAction(action);
        return PendingIntent.getBroadcast(context, 0, intent, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
    }

    /** Mutable, so that each row can add its own line. The intent names our own screen, so nothing else can receive it. */
    private static PendingIntent speak(Context context) {
        Intent intent = new Intent(context, SpeakActivity.class)
                .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TASK);
        int flags = PendingIntent.FLAG_UPDATE_CURRENT;
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) flags |= PendingIntent.FLAG_MUTABLE;
        return PendingIntent.getActivity(context, 0, intent, flags);
    }

    /** Opens Claude with a practice request for this situation, ready to send. This part needs internet. */
    static Intent talkIntent(Context context, Deck deck) {
        String request = context.getString(R.string.talk_request,
                context.getString("ja".equals(deck.lang()) ? R.string.japanese : R.string.chinese), deck.situation().name);
        return new Intent(Intent.ACTION_VIEW, Uri.parse("https://claude.ai/new?q=" + Uri.encode(request)))
                .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
    }

    private static PendingIntent talk(Context context, Deck deck) {
        return PendingIntent.getActivity(context, 1, talkIntent(context, deck),
                PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
    }
}
