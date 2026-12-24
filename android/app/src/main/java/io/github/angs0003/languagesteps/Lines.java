package io.github.angs0003.languagesteps;

import android.content.Context;
import android.content.Intent;
import android.text.SpannableString;
import android.text.Spanned;
import android.text.style.ForegroundColorSpan;
import android.view.View;
import android.widget.RemoteViews;

/** Makes one row of the widget's list. */
final class Lines {
    private Lines() { }

    static RemoteViews row(Context context, Deck deck, int position, boolean wide) {
        RemoteViews v = new RemoteViews(context.getPackageName(), wide ? R.layout.row_wide : R.layout.row);
        Phrase p = deck.lines().get(position);
        boolean hidden = deck.test() && !deck.isOpened(position);
        int accent = context.getColor("ja".equals(deck.lang()) ? R.color.ja : R.color.zh);

        // A line that Test has shown has a white border, so that it differs from the lines that are still to be said.
        v.setInt(R.id.row, "setBackgroundResource", deck.test() && !hidden ? R.drawable.row_open : R.drawable.row_background);
        // In two columns every line keeps the same height, so that lines cannot overlap.
        v.setViewVisibility(R.id.bottom, !hidden ? View.VISIBLE : wide ? View.INVISIBLE : View.GONE);
        if (hidden) {
            v.setTextViewText(R.id.top, p.english);
        } else {
            v.setTextViewText(R.id.top, p.text);
            String mark = p.hear ? context.getString(R.string.they_say) + " " : "";
            SpannableString line = new SpannableString(mark + p.reading + "  " + p.english);
            line.setSpan(new ForegroundColorSpan(accent), 0, mark.length() + p.reading.length(), Spanned.SPAN_EXCLUSIVE_EXCLUSIVE);
            v.setTextViewText(R.id.bottom, line);
        }
        // Completes the list's PendingIntent: the tapped line is heard, and in Test it is shown.
        v.setOnClickFillInIntent(R.id.row, new Intent()
                .putExtra(SpeakActivity.TEXT, p.text)
                .putExtra(SpeakActivity.LANG, deck.lang())
                .putExtra(SpeakActivity.LINE, position));
        return v;
    }
}
