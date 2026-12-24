package io.github.angs0003.languagesteps;

import android.content.Context;
import android.content.Intent;
import android.text.SpannableString;
import android.text.Spanned;
import android.text.style.ForegroundColorSpan;
import android.view.View;
import android.widget.RemoteViews;

/** Makes the rows of the widget's list. */
final class Lines {
    private Lines() { }

    /** A wide widget shows two lines in each row of the list. */
    static int rows(Deck deck, boolean wide) {
        int lines = deck.lines().size();
        return wide ? (lines + 1) / 2 : lines;
    }

    static RemoteViews row(Context context, Deck deck, int position, boolean wide) {
        if (!wide) {
            RemoteViews v = new RemoteViews(context.getPackageName(), R.layout.row);
            fill(context, v, deck, position, R.id.row, R.id.top, R.id.bottom);
            return v;
        }
        RemoteViews v = new RemoteViews(context.getPackageName(), R.layout.row_wide);
        int first = position * 2;
        fill(context, v, deck, first, R.id.row, R.id.top, R.id.bottom);
        boolean second = first + 1 < deck.lines().size();
        v.setViewVisibility(R.id.cell2, second ? View.VISIBLE : View.INVISIBLE);
        if (second) fill(context, v, deck, first + 1, R.id.cell2, R.id.top2, R.id.bottom2);
        return v;
    }

    private static void fill(Context context, RemoteViews v, Deck deck, int line, int cell, int top, int bottom) {
        Phrase p = deck.lines().get(line);
        boolean hidden = deck.test() && !deck.isOpened(line);
        int accent = context.getColor("ja".equals(deck.lang()) ? R.color.ja : R.color.zh);

        // A line that Test has shown has a white border, so that it differs from the lines that are still to be said.
        v.setInt(cell, "setBackgroundResource", deck.test() && !hidden ? R.drawable.row_open : R.drawable.row_background);
        v.setViewVisibility(bottom, hidden ? View.GONE : View.VISIBLE);
        if (hidden) {
            v.setTextViewText(top, p.english);
        } else {
            v.setTextViewText(top, p.text);
            String mark = p.hear ? context.getString(R.string.they_say) + " " : "";
            SpannableString second = new SpannableString(mark + p.reading + "  " + p.english);
            second.setSpan(new ForegroundColorSpan(accent), 0, mark.length() + p.reading.length(), Spanned.SPAN_EXCLUSIVE_EXCLUSIVE);
            v.setTextViewText(bottom, second);
        }
        // Completes the list's PendingIntent: the tapped line is heard, and in Test it is shown.
        v.setOnClickFillInIntent(cell, new Intent()
                .putExtra(SpeakActivity.TEXT, p.text)
                .putExtra(SpeakActivity.LANG, deck.lang())
                .putExtra(SpeakActivity.LINE, line));
    }
}
