"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { X } from "lucide-react";
import { useEffect, useState } from "react";
import { useForm } from "react-hook-form";
import * as z from "zod";
import { ImageUpload } from "@/components/image-upload";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Form,
  FormControl,
  FormDescription,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "@/components/ui/form";
import { Input } from "@/components/ui/input";
import { SaveButton } from "@/components/ui/save-button";
import { useUpdateProfile } from "@/hooks/useProfile";
import { useSaveState } from "@/hooks/useSaveState";

const profileSchema = z.object({
  username: z
    .string()
    .min(3, "Username must be at least 3 characters")
    .max(30, "Username must be less than 30 characters"),
  displayName: z
    .string()
    .min(1, "Display name is required")
    .max(50, "Display name must be less than 50 characters"),
  avatarUrl: z.string().optional(),
  bannerUrl: z.string().optional(),
});

type ProfileFormValues = z.infer<typeof profileSchema>;

export interface EditableProfile {
  username?: string;
  displayName?: string;
  avatarUrl?: string;
  bannerUrl?: string;
}

interface EditProfileDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  profile: EditableProfile;
  /** Called after a successful save (e.g. to refresh the auth session). */
  onSaved?: () => Promise<unknown> | unknown;
}

function toValues(profile: EditableProfile): ProfileFormValues {
  return {
    username: profile.username || "",
    displayName: profile.displayName || "",
    avatarUrl: profile.avatarUrl || "",
    bannerUrl: profile.bannerUrl || "",
  };
}

export function EditProfileDialog({
  open,
  onOpenChange,
  profile,
  onSaved,
}: EditProfileDialogProps) {
  const updateProfile = useUpdateProfile();
  const save = useSaveState();
  // ImageUpload keeps its own preview; remount it whenever the form resets.
  const [uploadKey, setUploadKey] = useState(0);

  const form = useForm<ProfileFormValues>({
    resolver: zodResolver(profileSchema),
    defaultValues: toValues(profile),
  });

  // Start from the saved profile every time the dialog opens.
  // biome-ignore lint/correctness/useExhaustiveDependencies: reset only when the dialog opens
  useEffect(() => {
    if (open) {
      form.reset(toValues(profile));
      save.reset();
      updateProfile.reset();
      setUploadKey((k) => k + 1);
    }
  }, [open]);

  const onSubmit = async (data: ProfileFormValues) => {
    await save.run(async () => {
      await updateProfile.mutateAsync(data);
      await onSaved?.();
      // New baseline, so the form is clean again and the button settles.
      form.reset(data);
    });
  };

  const discard = () => {
    form.reset();
    save.reset();
    setUploadKey((k) => k + 1);
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[92dvh] w-[calc(100%-2rem)] max-w-2xl overflow-y-auto rounded-2xl p-5 sm:p-6">
        <DialogHeader>
          <DialogTitle className="text-xl font-bold">Edit profile</DialogTitle>
          <DialogDescription>
            Your photo, banner and name are visible to anyone who views your
            profile.
          </DialogDescription>
        </DialogHeader>

        <Form {...form}>
          <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-6">
            <div className="space-y-2">
              <FormLabel className="text-sm font-medium">Banner</FormLabel>
              <ImageUpload
                key={`banner-${uploadKey}`}
                currentImage={form.watch("bannerUrl")}
                onImageChange={(url: string) =>
                  form.setValue("bannerUrl", url, { shouldDirty: true })
                }
                type="banner"
                size="banner"
              />
            </div>

            <div className="grid gap-6 sm:grid-cols-[auto_1fr] sm:items-start">
              <div className="space-y-2">
                <FormLabel className="text-sm font-medium">Photo</FormLabel>
                <ImageUpload
                  key={`avatar-${uploadKey}`}
                  currentImage={form.watch("avatarUrl")}
                  onImageChange={(url: string) =>
                    form.setValue("avatarUrl", url, { shouldDirty: true })
                  }
                  type="profile"
                  size="md"
                />
              </div>

              <div className="space-y-4">
                <FormField
                  control={form.control}
                  name="displayName"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Display name</FormLabel>
                      <FormControl>
                        <Input
                          placeholder="Your display name"
                          autoComplete="nickname"
                          {...field}
                          className="bg-secondary/50 border-border/50"
                        />
                      </FormControl>
                      <FormDescription>
                        Shown on your profile and playlists.
                      </FormDescription>
                      <FormMessage />
                    </FormItem>
                  )}
                />
                <FormField
                  control={form.control}
                  name="username"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Username</FormLabel>
                      <FormControl>
                        <Input
                          placeholder="your_username"
                          autoComplete="username"
                          spellCheck={false}
                          {...field}
                          className="bg-secondary/50 border-border/50"
                        />
                      </FormControl>
                      <FormDescription>
                        Your unique handle, shown as @username.
                      </FormDescription>
                      <FormMessage />
                    </FormItem>
                  )}
                />
              </div>
            </div>

            {updateProfile.isError && (
              <p className="text-sm text-destructive" role="alert">
                {updateProfile.error?.message || "Failed to update profile"}
              </p>
            )}

            <div className="flex flex-col-reverse gap-2 border-t border-border/60 pt-4 sm:flex-row sm:items-center sm:justify-end">
              <Button
                type="button"
                variant="ghost"
                disabled={!form.formState.isDirty}
                onClick={discard}
              >
                <X className="mr-1 h-4 w-4" />
                Discard
              </Button>
              <Button
                type="button"
                variant="ghost"
                onClick={() => onOpenChange(false)}
              >
                Close
              </Button>
              <SaveButton
                status={updateProfile.isPending ? "saving" : save.status}
                dirty={form.formState.isDirty}
              />
            </div>
          </form>
        </Form>
      </DialogContent>
    </Dialog>
  );
}
