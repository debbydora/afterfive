"use client";

import { BackLink } from "@/components/app/bits";
import {
  MarkAllButton,
  NotificationList,
  SelectButton,
  SelectionBar,
  useNotificationSelection,
  useNotifications,
} from "@/components/app/notifications";

export default function NotificationsPage() {
  const notes = useNotifications();
  const selection = useNotificationSelection(notes.items);
  return (
    <main
      id="main"
      className="px-4 pt-[max(1rem,env(safe-area-inset-top))] pb-10 md:px-20 lg:p-10"
    >
      <div className="lg:max-w-150 lg:rounded-4xl lg:bg-panel lg:p-6">
        <div className="flex items-center justify-between">
          <BackLink fallback="/home" className="-ml-2" />
          <div className="flex items-center gap-2">
            {!selection.selecting && (
              <MarkAllButton
                onClick={notes.markAll}
                disabled={!notes.unread || notes.markingAll}
              />
            )}
            <SelectButton selection={selection} disabled={!notes.items.length} />
          </div>
        </div>
        <h1 className="sr-only">Notifications</h1>
        <SelectionBar
          selection={selection}
          onDelete={notes.remove}
          busy={notes.removing}
          className="mt-4"
        />
        <div className="mt-6">
          <NotificationList
            selection={selection}
            onDelete={(id) => notes.remove([id])}
            items={notes.items}
            level="h2"
            onOpen={notes.markRead}
            isLoading={notes.isLoading}
            isError={notes.isError}
            hasMore={notes.hasMore}
            loadingMore={notes.loadingMore}
            onLoadMore={notes.loadMore}
          />
        </div>
      </div>
    </main>
  );
}
