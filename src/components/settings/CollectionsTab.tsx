import React, { useState } from "react";
import { Plus, Trash2 } from "lucide-react";

import { Button, cn, SURFACE_CLASS, TextInput } from "@/components/ui";
import { useLibraryStore } from "@/store/useLibraryStore";

/** Settings → Collections: create/delete custom library categories. */
export const CollectionsTab: React.FC = () => {
  const categories = useLibraryStore((s) => s.categories);
  const addCategory = useLibraryStore((s) => s.addCategory);
  const removeCategory = useLibraryStore((s) => s.removeCategory);
  const showToast = useLibraryStore((s) => s.showToast);

  const [newCategoryName, setNewCategoryName] = useState("");

  const handleCreateCategory = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newCategoryName.trim()) return;
    try {
      await addCategory(newCategoryName);
      setNewCategoryName("");
    } catch (err) {
      showToast(String(err), "error");
    }
  };

  return (
    <div className="space-y-6">
      <form
        onSubmit={handleCreateCategory}
        className={cn(SURFACE_CLASS, "flex gap-2 p-4")}
      >
        <TextInput
          value={newCategoryName}
          onChange={(e) => setNewCategoryName(e.target.value)}
          placeholder="New Collection Name (e.g. Couch Co-op, Shmups, 100% Completed)"
          className="flex-1 px-3.5 py-2 text-slate-800 dark:text-slate-100"
        />
        <Button
          type="submit"
          variant="primary"
          className="inline-flex items-center gap-1.5 px-5 py-2 shadow-[0_8px_20px_rgba(239,90,74,0.3)]"
        >
          <Plus className="h-3.5 w-3.5" />
          Create Collection
        </Button>
      </form>

      <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
        {categories.map((cat) => (
          <div
            key={cat.id}
            className={cn(
              SURFACE_CLASS,
              "flex items-center justify-between px-4 py-3"
            )}
          >
            <span className="text-sm font-bold text-slate-800 dark:text-slate-100">{cat.name}</span>
            <Button
              variant="danger"
              onClick={() => void removeCategory(cat.id)}
              title="Delete Collection"
            >
              <Trash2 className="h-3.5 w-3.5" />
            </Button>
          </div>
        ))}
      </div>
    </div>
  );
};
