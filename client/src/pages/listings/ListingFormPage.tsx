import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { Dialog } from '../../components/ui/Dialog';
import { Button } from '../../components/ui/Button';
import { FormField } from '../../components/ui/FormField';
import { Input } from '../../components/ui/Input';
import { Textarea } from '../../components/ui/Textarea';
import { ErrorState } from '../../components/common/ErrorState';
import { LoadingState } from '../../components/common/LoadingState';
import { useToast } from '../../components/ui/Toast';
import { useGenres } from '../../hooks/useGenres';
import {
  useCreateListing,
  useDeleteListing,
  useListing,
  useRemoveListingImage,
  useReorderListingImages,
  useSetAvailability,
  useUpdateListing,
  useUploadListingImage,
} from '../../hooks/useListings';
import { getErrorMessage } from '../../lib/errors';
import { ROUTES } from '../../constants';
import {
  LISTING_CONDITIONS,
  LISTING_METHODS,
  listingFormSchema,
  normalizeIsbn,
  type ListingFormValues,
} from '../../schemas/listing.schema';

const EMPTY_FORM: ListingFormValues = {
  title: '',
  author: '',
  isbn: '',
  genreId: 0,
  description: '',
  condition: 'GOOD',
  methods: [],
};

const MAX_IMAGE_SIZE = 5 * 1024 * 1024;
const ACCEPTED_IMAGE_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp']);

export default function ListingFormPage() {
  const { id } = useParams<{ id: string }>();
  const isEditing = Boolean(id);
  const navigate = useNavigate();
  const toast = useToast();
  const { data: listing, status: listingStatus, refetch } = useListing(id);
  const { data: genres = [], isPending: genresPending } = useGenres();
  const createListing = useCreateListing();
  const updateListing = useUpdateListing();
  const deleteListing = useDeleteListing();
  const uploadImage = useUploadListingImage();
  const removeImage = useRemoveListingImage();
  const reorderImages = useReorderListingImages();
  const setAvailability = useSetAvailability();
  const [selectedFiles, setSelectedFiles] = useState<File[]>([]);
  const [uploadedFileCount, setUploadedFileCount] = useState(0);
  const [uploadingFileIndex, setUploadingFileIndex] = useState<number | null>(null);
  const [savedListingId, setSavedListingId] = useState<string | null>(null);
  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false);
  const loadedListingId = useRef<string | null>(null);
  const closeDeleteDialog = useCallback(() => setDeleteDialogOpen(false), []);
  const {
    register,
    handleSubmit,
    reset,
    watch,
    setValue,
    setError,
    clearErrors,
    formState: { errors, isSubmitting },
  } = useForm<ListingFormValues>({
    resolver: zodResolver(listingFormSchema),
    defaultValues: EMPTY_FORM,
  });
  const methods = watch('methods');
  const filePreviews = useMemo(
    () => selectedFiles.map((file) => URL.createObjectURL(file)),
    [selectedFiles]
  );

  useEffect(
    () => () => filePreviews.forEach((url) => URL.revokeObjectURL(url)),
    [filePreviews]
  );

  useEffect(() => {
    if (listing && loadedListingId.current !== listing.id) {
      loadedListingId.current = listing.id;
      reset({
        title: listing.title,
        author: listing.author,
        isbn: listing.isbn ?? '',
        genreId: listing.genre.id,
        description: listing.description ?? '',
        condition: listing.condition,
        methods: listing.methods,
      });
    }
  }, [listing, reset]);

  if (isEditing && listingStatus === 'pending') {
    return <LoadingState label="Loading your listing…" />;
  }

  if (isEditing && (listingStatus === 'error' || !listing)) {
    return (
      <div className="max-w-3xl mx-auto px-4 sm:px-6 py-10">
        <ErrorState message="Couldn't load this listing." onRetry={refetch} />
      </div>
    );
  }

  const existingImages = listing?.images ?? [];
  const currentAvailability = listing?.availability ?? 'AVAILABLE';

  function addFiles(fileList: FileList | null) {
    if (!fileList) return;
    const files = Array.from(fileList);
    const availableSlots = 5 - existingImages.length - (selectedFiles.length - uploadedFileCount);
    if (files.length > availableSlots) {
      toast.error(`A listing can have at most 5 photos. You can add ${Math.max(availableSlots, 0)} more.`);
      return;
    }
    const invalidFile = files.find(
      (file) => !ACCEPTED_IMAGE_TYPES.has(file.type) || file.size > MAX_IMAGE_SIZE
    );
    if (invalidFile) {
      toast.error(
        ACCEPTED_IMAGE_TYPES.has(invalidFile.type)
          ? `${invalidFile.name} is larger than 5 MB.`
          : `${invalidFile.name} is not a JPEG, PNG, or WebP image.`
      );
      return;
    }

    clearErrors('root');
    setSelectedFiles((current) => [...current, ...files]);
  }

  async function saveListing(values: ListingFormValues) {
    const pendingFileCount = selectedFiles.length - uploadedFileCount;
    if (!isEditing && !savedListingId && pendingFileCount < 1) {
      setError('root', { message: 'Add at least one photo before saving this listing.' });
      return;
    }
    if (isEditing && existingImages.length + pendingFileCount < 1) {
      setError('root', { message: 'A listing must have at least one photo.' });
      return;
    }

    clearErrors('root');
    try {
      const input = {
        ...values,
        isbn: normalizeIsbn(values.isbn),
        description: values.description.trim() || null,
      };
      let listingId = id ?? savedListingId;
      if (listingId) {
        await updateListing.mutateAsync({ id: listingId, input });
      } else {
        const created = await createListing.mutateAsync(input);
        listingId = created.id;
        setSavedListingId(created.id);
      }

      for (let index = uploadedFileCount; index < selectedFiles.length; index += 1) {
        setUploadingFileIndex(index);
        try {
          await uploadImage.mutateAsync({ id: listingId, file: selectedFiles[index] });
          setUploadedFileCount(index + 1);
        } finally {
          setUploadingFileIndex(null);
        }
      }

      toast.success(isEditing ? 'Your listing has been updated.' : 'Your book is on the shelf.');
      navigate(ROUTES.LISTING(listingId));
    } catch (error) {
      setError('root', { message: getErrorMessage(error) });
      if (savedListingId || (!isEditing && createListing.isSuccess)) {
        setError('root', {
          message: `${getErrorMessage(error)} Your listing is saved. Retry to finish uploading its photos.`,
        });
      }
    }
  }

  async function handleDeleteListing() {
    if (!id) return;
    try {
      await deleteListing.mutateAsync(id);
      toast.success('Your listing was removed.');
      navigate(ROUTES.SHELF);
    } catch (error) {
      toast.error(getErrorMessage(error));
    }
  }

  async function handleRemoveImage(imageId: string) {
    if (!id || existingImages.length <= 1) return;
    try {
      await removeImage.mutateAsync({ id, imageId });
      toast.success('Photo removed.');
    } catch (error) {
      toast.error(getErrorMessage(error));
    }
  }

  async function moveImage(imageIndex: number, direction: -1 | 1) {
    if (!id) return;
    const targetIndex = imageIndex + direction;
    if (targetIndex < 0 || targetIndex >= existingImages.length) return;
    const imageIds = existingImages.map((image) => image.id);
    [imageIds[imageIndex], imageIds[targetIndex]] = [imageIds[targetIndex], imageIds[imageIndex]];
    try {
      await reorderImages.mutateAsync({ id, imageIds });
    } catch (error) {
      toast.error(getErrorMessage(error));
    }
  }

  async function handleAvailabilityChange(available: boolean) {
    if (!listing) return;
    try {
      await setAvailability.mutateAsync({
        id: listing.id,
        availability: available ? 'AVAILABLE' : 'UNAVAILABLE',
      });
      toast.success('Listing availability updated.');
    } catch (error) {
      toast.error(getErrorMessage(error));
    }
  }

  if (isEditing && !listing) return null;

  return (
    <div className="max-w-3xl mx-auto px-4 sm:px-6 lg:px-8 py-8 sm:py-12">
      <Link to={ROUTES.SHELF} className="text-sm text-[var(--text-muted)] hover:text-[var(--primary)]">
        ← My Shelf
      </Link>
      <h1 className="font-serif text-3xl text-[var(--text-main)] mt-4 mb-2">
        {isEditing ? 'Edit your listing' : 'List a book'}
      </h1>
      <p className="text-sm text-[var(--text-muted)] mb-8">
        Share one physical copy with readers in the Treehouse community.
      </p>

      <form onSubmit={handleSubmit(saveListing)} noValidate className="flex flex-col gap-6">
        {errors.root && (
          <p role="alert" className="text-sm text-[var(--error-text)] bg-[var(--error)] px-3 py-2 rounded">
            {errors.root.message}
          </p>
        )}

        <div className="grid gap-5 sm:grid-cols-2">
          <FormField label="Title" htmlFor="listing-title" error={errors.title?.message} required>
            <Input
              id="listing-title"
              maxLength={200}
              error={Boolean(errors.title)}
              {...register('title')}
            />
          </FormField>
          <FormField label="Author" htmlFor="listing-author" error={errors.author?.message} required>
            <Input
              id="listing-author"
              maxLength={200}
              error={Boolean(errors.author)}
              {...register('author')}
            />
          </FormField>
        </div>

        <div className="grid gap-5 sm:grid-cols-2">
          <FormField label="ISBN (optional)" htmlFor="listing-isbn" error={errors.isbn?.message}>
            <Input
              id="listing-isbn"
              autoComplete="off"
              maxLength={20}
              placeholder="ISBN-10 or ISBN-13"
              error={Boolean(errors.isbn)}
              {...register('isbn')}
            />
          </FormField>
          <FormField label="Genre" htmlFor="listing-genre" error={errors.genreId?.message} required>
            <select
              id="listing-genre"
              className="input-base w-full px-3 py-2 text-sm"
              disabled={genresPending}
              {...register('genreId', { valueAsNumber: true })}
            >
              <option value={0}>Choose a genre</option>
              {genres.map((genre) => (
                <option key={genre.id} value={genre.id}>{genre.name}</option>
              ))}
            </select>
          </FormField>
        </div>

        <FormField label="Condition" htmlFor="listing-condition" error={errors.condition?.message} required>
          <select
            id="listing-condition"
            className="input-base w-full px-3 py-2 text-sm"
            {...register('condition')}
          >
            {LISTING_CONDITIONS.map((condition) => (
              <option key={condition} value={condition}>
                {condition.replace(/_/g, ' ').toLowerCase()}
              </option>
            ))}
          </select>
        </FormField>

        <fieldset>
          <legend className="text-sm font-medium text-[var(--text-muted)] mb-2">
            How are you open to sharing? <span className="text-[var(--primary)]">*</span>
          </legend>
          <div className="flex flex-wrap gap-x-6 gap-y-3">
            {LISTING_METHODS.map((method) => (
              <label key={method} className="inline-flex items-center gap-2 text-sm text-[var(--text-main)]">
                <input
                  type="checkbox"
                  checked={methods.includes(method)}
                  onChange={(event) => {
                    const nextMethods = event.target.checked
                      ? [...methods, method]
                      : methods.filter((item) => item !== method);
                    setValue('methods', nextMethods, { shouldValidate: true });
                  }}
                  className="accent-[var(--primary)]"
                />
                {method.charAt(0) + method.slice(1).toLowerCase()}
              </label>
            ))}
          </div>
          {errors.methods?.message && (
            <p role="alert" className="text-xs text-[var(--error-text)] mt-1">
              {errors.methods.message}
            </p>
          )}
          <p className="text-xs text-[var(--secondary-text)] mt-1">
            You&apos;ll agree on price and details directly with the other reader.
          </p>
        </fieldset>

        <FormField label="About this copy (optional)" htmlFor="listing-description" error={errors.description?.message}>
          <Textarea
            id="listing-description"
            maxLength={2000}
            rows={5}
            placeholder="Describe the condition or anything a reader should know."
            error={Boolean(errors.description)}
            {...register('description')}
          />
        </FormField>

        {isEditing && listing && (
          <section aria-labelledby="current-photos-heading">
            <h2 id="current-photos-heading" className="text-sm font-medium text-[var(--text-muted)] mb-3">
              Current photos ({existingImages.length}/5)
            </h2>
            {existingImages.length === 0 ? (
              <p className="text-sm text-[var(--text-muted)]">Add a photo to make this listing visible in Explore.</p>
            ) : (
              <ul className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                {existingImages.map((image, index) => (
                  <li key={image.id} className="card p-2 flex flex-col gap-2">
                    <img
                      src={image.thumbUrl}
                      alt={`Listing photo ${index + 1}`}
                      className="w-full aspect-[2/3] object-cover"
                    />
                    <p className="text-xs text-[var(--text-muted)]">
                      {index === 0 ? 'Cover photo' : `Photo ${index + 1}`}
                    </p>
                    <div className="flex flex-wrap gap-1">
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        disabled={index === 0 || reorderImages.isPending}
                        onClick={() => moveImage(index, -1)}
                        aria-label={`Move photo ${index + 1} earlier`}
                      >
                        Move up
                      </Button>
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        disabled={index === existingImages.length - 1 || reorderImages.isPending}
                        onClick={() => moveImage(index, 1)}
                        aria-label={`Move photo ${index + 1} later`}
                      >
                        Move down
                      </Button>
                      <Button
                        type="button"
                        size="sm"
                        variant="danger"
                        disabled={existingImages.length <= 1 || removeImage.isPending}
                        onClick={() => handleRemoveImage(image.id)}
                      >
                        Remove
                      </Button>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </section>
        )}

        <FormField
          label={isEditing ? 'Add photos' : 'Photos'}
          htmlFor="listing-photos"
          hint="JPEG, PNG, or WebP; up to 5 MB each and 5 photos total."
          required={!isEditing}
        >
          <Input
            id="listing-photos"
            type="file"
            accept="image/jpeg,image/png,image/webp"
            multiple
            disabled={Boolean(savedListingId) || isSubmitting}
            onChange={(event) => {
              addFiles(event.target.files);
              event.target.value = '';
            }}
          />
        </FormField>

        {selectedFiles.length > 0 && (
          <ul className="grid grid-cols-2 sm:grid-cols-3 gap-3" aria-label="Selected photos">
            {selectedFiles.map((file, index) => (
              <li key={`${file.name}-${file.lastModified}-${index}`} className="card p-2">
                <img
                  src={filePreviews[index]}
                  alt={`Preview of ${file.name}`}
                  className="w-full aspect-[2/3] object-cover"
                />
                <p className="text-xs text-[var(--text-muted)] mt-2 truncate">{file.name}</p>
                {uploadingFileIndex === index ? (
                  <p role="status" className="text-xs text-[var(--text-muted)] mt-1">Uploading…</p>
                ) : index < uploadedFileCount ? (
                  <p className="text-xs text-[var(--success-text)] mt-1">Uploaded</p>
                ) : (
                  <button
                    type="button"
                    disabled={Boolean(savedListingId) || isSubmitting}
                    onClick={() => {
                      setSelectedFiles((files) => files.filter((_, fileIndex) => fileIndex !== index));
                    }}
                    className="text-xs text-[var(--error-text)] mt-1 hover:underline disabled:opacity-50"
                  >
                    Remove photo
                  </button>
                )}
              </li>
            ))}
          </ul>
        )}

        {isEditing && listing && (
          <label className="flex items-center justify-between gap-4 border-y border-[var(--border)] py-4">
            <span>
              <span className="block text-sm font-medium text-[var(--text-main)]">Available to share</span>
              <span className="block text-xs text-[var(--text-muted)] mt-1">
                Mark unavailable when you aren&apos;t sharing this copy.
              </span>
            </span>
            <input
              type="checkbox"
              role="switch"
              aria-label="Listing available to share"
              checked={currentAvailability === 'AVAILABLE'}
              disabled={setAvailability.isPending}
              onChange={(event) => handleAvailabilityChange(event.target.checked)}
              className="h-5 w-5 accent-[var(--primary)]"
            />
          </label>
        )}

        <div className="flex flex-col-reverse sm:flex-row sm:justify-between gap-3">
          {isEditing && (
            <Button type="button" variant="danger" onClick={() => setDeleteDialogOpen(true)}>
              Delete listing
            </Button>
          )}
          <Button type="submit" variant="primary" loading={isSubmitting} className="sm:ml-auto">
            {savedListingId ? 'Save and retry photo uploads' : isEditing ? 'Save changes' : 'List this book'}
          </Button>
        </div>
      </form>

      <Dialog
        open={deleteDialogOpen}
        onClose={closeDeleteDialog}
        title="Remove this listing?"
        description="This removes the listing from discovery and cancels pending requests."
      >
        <p className="text-sm text-[var(--text-muted)] mb-5">
          The book will no longer appear in Explore. Pending requests will be cancelled.
        </p>
        <div className="flex justify-end gap-3">
          <Button variant="outline" onClick={() => setDeleteDialogOpen(false)}>Keep listing</Button>
          <Button variant="danger" loading={deleteListing.isPending} onClick={handleDeleteListing}>
            Delete listing
          </Button>
        </div>
      </Dialog>
    </div>
  );
}
