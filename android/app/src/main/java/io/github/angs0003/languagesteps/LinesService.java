package io.github.angs0003.languagesteps;

import android.content.Context;
import android.content.Intent;
import android.widget.RemoteViews;
import android.widget.RemoteViewsService;

/** Gives the home screen the rows of the list. */
public class LinesService extends RemoteViewsService {
    static final String WIDE = "wide";

    @Override
    public RemoteViewsFactory onGetViewFactory(Intent intent) {
        return new Factory(getApplicationContext(), intent.getBooleanExtra(WIDE, false));
    }

    private static final class Factory implements RemoteViewsFactory {
        private final Context context;
        private final boolean wide;
        private Deck deck;

        Factory(Context context, boolean wide) {
            this.context = context;
            this.wide = wide;
        }

        @Override public void onCreate() { onDataSetChanged(); }
        @Override public void onDataSetChanged() { deck = DeckStore.load(context); }
        @Override public void onDestroy() { }
        @Override public int getCount() { return Lines.rows(deck, wide); }
        @Override public RemoteViews getViewAt(int position) {
            return position < getCount() ? Lines.row(context, deck, position, wide) : null;
        }
        @Override public RemoteViews getLoadingView() { return null; }
        @Override public int getViewTypeCount() { return 1; }
        @Override public long getItemId(int position) { return position; }
        @Override public boolean hasStableIds() { return false; }
    }
}
