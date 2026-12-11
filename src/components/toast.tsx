import { sileo, type SileoOptions } from "sileo"

export type ToastOptions =
    | string
    | {
        title?: string,
        description?: string | React.ReactNode,
        icon?: React.ReactNode,
        /** Milliseconds on screen; `null` keeps the toast until the user swipes it away. */
        duration?: number | null,
        position?: "top-left" | "top-right" | "bottom-left" | "bottom-right" | "top-center" | "bottom-center"
        fill?: string,
        styles?: {
            title?: string;
            description?: string;
            badge?: string;
            button?: string;
        }
    }

let toastCount = 0

// sileo gives every toast without an id the same one, so a new toast would replace the one on screen.
// A fresh id per toast lets them stack. sileo reads `id` but does not declare it in its types.
export const withOwnId = (options: SileoOptions): SileoOptions =>
    ({ ...options, id: `ev-toast-${++toastCount}` }) as SileoOptions

const normalizeOptions = (options: ToastOptions): SileoOptions => {
    if (typeof options === 'string') {
        return withOwnId({
            description: options,
            icon: null,
            fill: '#031111',
            styles: {
                title: 'text-default',
                description: 'text-default',
            }
        })
    }
    const { title, description, position, duration, icon } = options;
    return withOwnId({
        title,
        description: description || '',
        position: position,
        duration: duration,
        icon: icon || null,
        fill: options.fill || '#031111',
        styles: options.styles || undefined
    })
}

export const toast = {
    success: (opts: ToastOptions) => {
        sileo.success(normalizeOptions(opts));
    },
    error: (opts: ToastOptions) => {
        sileo.error(normalizeOptions(opts));
    },
    info: (opts: ToastOptions) => {
        sileo.info(normalizeOptions(opts));
    },
    warning: (opts: ToastOptions) => {
        sileo.warning(normalizeOptions(opts));
    },
    custom: (opts: ToastOptions) => {
        sileo.show(normalizeOptions(opts));
    }
};
