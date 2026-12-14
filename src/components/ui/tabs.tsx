import * as React from "react"
import { Tabs as TabsPrimitive } from "radix-ui"
import { cn } from "@/lib/utils"

function Tabs({ className, ...props }: React.ComponentProps<typeof TabsPrimitive.Root>) {
  return <TabsPrimitive.Root data-slot="tabs" className={cn("flex min-w-0 flex-col gap-4", className)} {...props} />
}

/** 탭 줄: 휴대폰에서는 머리(56px) 아래 고정, PC는 화면 맨 위 고정. 글자 15px, 누르는 칸 44px.
 * 탭이 많아 넘치면(신혼집 375) 줄바꿈·잘림 없이 가로 스크롤. 밑줄은 inset 그림자로 그려 스크롤 상자에 잘리지 않게 */
function TabsList({ className, ...props }: React.ComponentProps<typeof TabsPrimitive.List>) {
  return (
    <TabsPrimitive.List data-slot="tabs-list"
      className={cn("sticky top-14 z-20 -mx-4 flex overflow-x-auto overflow-y-hidden bg-background/95 px-4 shadow-[inset_0_-1px_0_var(--border)] backdrop-blur [scrollbar-width:none] sm:-mx-6 sm:px-6 lg:top-0 lg:-mx-8 lg:px-8 [&::-webkit-scrollbar]:hidden", className)} {...props} />
  )
}

function TabsTrigger({ className, ...props }: React.ComponentProps<typeof TabsPrimitive.Trigger>) {
  return (
    <TabsPrimitive.Trigger data-slot="tabs-trigger"
      className={cn("relative flex h-12 min-w-11 flex-1 shrink-0 items-center justify-center border-b-2 border-transparent px-3 text-[15px] font-semibold whitespace-nowrap text-muted-foreground outline-none transition-colors hover:text-foreground focus-visible:ring-2 focus-visible:ring-primary/50 data-[state=active]:border-primary data-[state=active]:text-primary sm:flex-none sm:px-5", className)} {...props} />
  )
}

function TabsContent({ className, ...props }: React.ComponentProps<typeof TabsPrimitive.Content>) {
  return <TabsPrimitive.Content data-slot="tabs-content" className={cn("grid gap-6 outline-none", className)} {...props} />
}

export { Tabs, TabsList, TabsTrigger, TabsContent }
