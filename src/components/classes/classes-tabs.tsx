"use client";

import type { ReactNode } from "react";
import { CalendarDays, Dumbbell } from "lucide-react";

import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";

type ClassesTabsProps = {
  calendar: ReactNode;
  catalog: ReactNode;
};

export function ClassesTabs({ calendar, catalog }: ClassesTabsProps) {
  return (
    <Tabs defaultValue="calendar" className="gap-4">
      <TabsList className="w-full sm:w-fit">
        <TabsTrigger value="calendar" className="px-3">
          <CalendarDays aria-hidden="true" />
          Calendario
        </TabsTrigger>
        <TabsTrigger value="catalog" className="px-3">
          <Dumbbell aria-hidden="true" />
          Clases
        </TabsTrigger>
      </TabsList>

      <TabsContent value="calendar">
        {calendar}
      </TabsContent>

      <TabsContent value="catalog" className="space-y-5">
        {catalog}
      </TabsContent>
    </Tabs>
  );
}
