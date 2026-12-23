"use client";

import type { ReactNode } from "react";
import * as Dialog from "@radix-ui/react-dialog";
import { AnimatePresence, motion, useDragControls, useMotionValue, type PanInfo } from "framer-motion";
import { X } from "lucide-react";
import { cn } from "@/lib/cn";

interface SheetProps {
  open: boolean;
  onClose: () => void;
  title: string;
  description?: ReactNode;
  children: ReactNode;
  /** False while something that shouldn't be interrupted is running. */
  closable?: boolean;
  /** Read out, but not shown: for sheets that draw their own heading. */
  hideTitle?: boolean;
  className?: string;
}

/** Tapping a notification or a wallet step on top of a sheet isn't tapping away from it. */
const keepOpenUnderneath = (event: CustomEvent & { target: EventTarget | null }) => {
  if (event.target instanceof Element && event.target.closest("[data-above-sheets]")) event.preventDefault();
};

/** Pulled this far down (pixels), or flicked this fast (pixels a second), a sheet closes. */
const PULL = 110;
const FLICK = 350;

/**
 * Slides up from the bottom on phones, where its top edge can be dragged down to
 * close it. Sits in the middle on bigger screens.
 */
export function Sheet({ open, onClose, title, description, children, closable = true, hideTitle = false, className }: SheetProps) {
  const y = useMotionValue(0);
  const drag = useDragControls();
  const letGo = (_: unknown, { offset, velocity }: PanInfo) => {
    if (closable && offset.y > 0 && (offset.y > PULL || velocity.y > FLICK)) onClose();
  };
  return (
    <Dialog.Root open={open} onOpenChange={(next) => !next && closable && onClose()}>
      <AnimatePresence>
        {open && (
          <Dialog.Portal forceMount>
            <Dialog.Overlay asChild forceMount>
              <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.2 }} className="fixed inset-0 z-100 bg-black/75 backdrop-blur-xs" />
            </Dialog.Overlay>
            <div className="pointer-events-none fixed inset-0 z-100 flex items-end justify-center sm:items-center sm:p-6">
              <Dialog.Content asChild forceMount onInteractOutside={keepOpenUnderneath} {...(!description && { "aria-describedby": undefined })}>
                <motion.div
                  initial={{ y: 60, opacity: 0 }}
                  animate={{ y: 0, opacity: 1 }}
                  // Dragged away, it carries on down instead of jumping back first.
                  variants={{ gone: () => (y.get() > 10 ? { y: window.innerHeight } : { y: 60, opacity: 0 }) }}
                  exit="gone"
                  style={{ y }}
                  drag="y"
                  dragControls={drag}
                  dragListener={false}
                  dragConstraints={{ top: 0, bottom: 0 }}
                  dragElastic={{ top: 0, bottom: closable ? 1 : 0.12 }}
                  onDragEnd={letGo}
                  transition={{ type: "spring", stiffness: 420, damping: 38 }}
                  className={cn(
                    "pointer-events-auto relative flex max-h-[92dvh] w-full flex-col overflow-hidden rounded-t-[2rem] border border-line bg-surface text-white shadow-2xl outline-none sm:max-w-md sm:rounded-[2rem]",
                    className,
                  )}
                >
                  <div aria-hidden onPointerDown={(event) => drag.start(event)} className="group absolute inset-x-0 top-0 z-10 flex h-11 cursor-grab touch-none justify-center pt-3 select-none active:cursor-grabbing sm:hidden">
                    <span className="h-1 w-10 rounded-full bg-white/25 transition group-active:w-14 group-active:bg-white/50" />
                  </div>
                  <div className="overflow-y-auto overscroll-contain px-5 pt-9 pb-[max(1.5rem,env(safe-area-inset-bottom))] sm:px-7 sm:pt-7 sm:pb-7">
                    <div className={cn("pr-12", hideTitle && "sr-only")}>
                      <Dialog.Title className="text-xl font-semibold">{title}</Dialog.Title>
                      {description && <Dialog.Description asChild><div className="mt-1.5 text-sm leading-relaxed text-neutral-400">{description}</div></Dialog.Description>}
                    </div>
                    <div className={cn(!hideTitle && "mt-5")}>{children}</div>
                  </div>
                  {closable && (
                    <Dialog.Close aria-label="Close" className="absolute top-4 right-4 z-10 flex size-10 items-center justify-center rounded-full bg-neutral-800 text-neutral-400 transition hover:bg-neutral-700 hover:text-white">
                      <X size={16} />
                    </Dialog.Close>
                  )}
                </motion.div>
              </Dialog.Content>
            </div>
          </Dialog.Portal>
        )}
      </AnimatePresence>
    </Dialog.Root>
  );
}
