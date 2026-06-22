document.addEventListener('DOMContentLoaded', () => {
    const bgCanvas = document.getElementById('bg-canvas');
    const creatorCard = document.getElementById('note-creator');
    const textarea = document.getElementById('note-textarea');
    const noteForm = document.getElementById('note-form');
    const colorBtns = document.querySelectorAll('.color-btn');
    
    // Tag Selection inside creator
    const tagSelector = document.getElementById('tag-selector');
    const tagBtns = tagSelector.querySelectorAll('.tag-btn');
    
    // Grid lists
    const pinnedSection = document.getElementById('pinned-section');
    const pinnedGrid = document.getElementById('pinned-grid');
    const othersSection = document.getElementById('others-section');
    const othersHeader = document.getElementById('others-header');
    const notesGrid = document.getElementById('notes-grid');
    
    // Filters & Search
    const filterPills = document.getElementById('filter-pills');
    const searchInput = document.getElementById('search-input');
    const emptyState = document.getElementById('empty-state');
    const loadingState = document.getElementById('loading-state');

    let notesData = [];
    let selectedColor = '#ffffff';
    let selectedTag = 'General';
    let activeFilter = 'all';

    // Interactive mouse backdrop follower
    document.addEventListener('mousemove', (e) => {
        const x = (e.clientX / window.innerWidth) * 100;
        const y = (e.clientY / window.innerHeight) * 100;
        bgCanvas.style.setProperty('--mouse-x', `${x}%`);
        bgCanvas.style.setProperty('--mouse-y', `${y}%`);
    });

    // Auto-expand textarea on focus
    textarea.addEventListener('focus', () => {
        creatorCard.classList.add('expanded');
        textarea.rows = 3;
    });

    // Collapse creator on clicking outside
    document.addEventListener('click', (e) => {
        if (!creatorCard.contains(e.target) && textarea.value.trim() === '') {
            creatorCard.classList.remove('expanded');
            textarea.rows = 1;
        }
    });

    // Handle note-color selections
    colorBtns.forEach(btn => {
        btn.addEventListener('click', () => {
            colorBtns.forEach(b => b.classList.remove('active'));
            btn.classList.add('active');
            selectedColor = btn.dataset.color;
        });
    });

    // Handle tag picker selection
    tagBtns.forEach(btn => {
        btn.addEventListener('click', () => {
            tagBtns.forEach(b => b.classList.remove('active'));
            btn.classList.add('active');
            selectedTag = btn.dataset.tag;
        });
    });

    // Handle toolbar filter pill selections
    filterPills.querySelectorAll('.filter-pill').forEach(pill => {
        pill.addEventListener('click', () => {
            filterPills.querySelectorAll('.filter-pill').forEach(p => p.classList.remove('active'));
            pill.classList.add('active');
            activeFilter = pill.dataset.filter;
            applyFilterAndSearch();
        });
    });

    // Handle search query updates
    searchInput.addEventListener('input', () => {
        applyFilterAndSearch();
    });

    // Fetch notes from Flask API
    async function fetchNotes() {
        try {
            loadingState.classList.remove('hidden');
            emptyState.classList.add('hidden');
            
            const response = await fetch('/api/notes');
            if (!response.ok) throw new Error('Failed to fetch notes');
            
            notesData = await response.json();
            applyFilterAndSearch();
        } catch (error) {
            console.error('Error fetching notes:', error);
            notesGrid.innerHTML = `
                <div class="loading-state">
                    <i class="fa-solid fa-triangle-exclamation spinner" style="color: #ef4444;"></i>
                    <p>Failed to load workspace. Please refresh.</p>
                </div>
            `;
        } finally {
            loadingState.classList.add('hidden');
        }
    }

    // Apply active filter and active search text query
    function applyFilterAndSearch() {
        const query = searchInput.value.toLowerCase().trim();
        
        const filtered = notesData.filter(note => {
            const matchesFilter = (activeFilter === 'all' || note.tag === activeFilter);
            const matchesSearch = note.content.toLowerCase().includes(query);
            return matchesFilter && matchesSearch;
        });

        renderNotes(filtered);
    }

    // Render lists separating Pinned vs Other notes
    function renderNotes(notes) {
        // Clear columns
        pinnedGrid.innerHTML = '';
        notesGrid.innerHTML = '';

        const pinned = notes.filter(n => n.is_pinned);
        const others = notes.filter(n => !n.is_pinned);

        // Manage Pinned container state
        if (pinned.length > 0) {
            pinnedSection.classList.remove('hidden');
            pinned.forEach(note => {
                const card = createNoteCard(note);
                pinnedGrid.appendChild(card);
            });
        } else {
            pinnedSection.classList.add('hidden');
        }

        // Manage Others container state
        if (others.length > 0) {
            othersSection.classList.remove('hidden');
            others.forEach(note => {
                const card = createNoteCard(note);
                notesGrid.appendChild(card);
            });
            // Show "Others" section header only if we have pinned notes as well
            if (pinned.length > 0) {
                othersHeader.classList.remove('hidden');
            } else {
                othersHeader.classList.add('hidden');
            }
        } else {
            othersSection.classList.add('hidden');
        }

        // Empty states management
        if (notes.length === 0) {
            emptyState.classList.remove('hidden');
        } else {
            emptyState.classList.add('hidden');
        }
    }

    // Create note card DOM element
    function createNoteCard(note) {
        const card = document.createElement('div');
        card.className = 'note-card animate-entrance';
        card.setAttribute('data-theme', note.color);
        
        card.innerHTML = `
            <div class="note-card-header">
                <button class="pin-note-btn ${note.is_pinned ? 'pinned' : ''}" title="${note.is_pinned ? 'Unpin note' : 'Pin note'}">
                    <i class="fa-solid fa-thumbtack"></i>
                </button>
            </div>
            <div class="note-content">${escapeHTML(note.content)}</div>
            <div class="note-footer">
                <div class="note-tag-badge">${escapeHTML(note.tag)}</div>
                <span class="note-date">${formatDate(note.created_at)}</span>
                <button class="delete-note-btn" title="Delete note">
                    <i class="fa-regular fa-trash-can"></i>
                </button>
            </div>
        `;

        // Pin button listener
        const pinBtn = card.querySelector('.pin-note-btn');
        pinBtn.addEventListener('click', async (e) => {
            e.stopPropagation();
            await togglePinNote(note.id, !note.is_pinned);
        });

        // Delete button listener
        const deleteBtn = card.querySelector('.delete-note-btn');
        deleteBtn.addEventListener('click', async (e) => {
            e.stopPropagation();
            if (confirm('Are you sure you want to delete this note?')) {
                await deleteNote(note.id, card);
            }
        });

        return card;
    }

    // Add note
    noteForm.addEventListener('submit', async (e) => {
        e.preventDefault();
        const content = textarea.value.trim();
        if (!content) return;

        const submitBtn = document.getElementById('submit-btn');
        submitBtn.disabled = true;
        submitBtn.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i> Adding...';

        try {
            const response = await fetch('/api/notes', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    content: content,
                    color: selectedColor,
                    tag: selectedTag
                })
            });

            if (!response.ok) throw new Error('Failed to save note');
            const newNote = await response.json();
            
            notesData.unshift(newNote);
            applyFilterAndSearch();

            // Clear inputs
            textarea.value = '';
            textarea.rows = 1;
            creatorCard.classList.remove('expanded');
            
            // Reset color/tag state
            colorBtns.forEach(b => b.classList.remove('active'));
            colorBtns[0].classList.add('active');
            selectedColor = '#ffffff';
            
            tagBtns.forEach(b => b.classList.remove('active'));
            tagBtns[0].classList.add('active');
            selectedTag = 'General';

        } catch (error) {
            console.error('Error adding note:', error);
            alert('Failed to save note. Please try again.');
        } finally {
            submitBtn.disabled = false;
            submitBtn.innerHTML = '<i class="fa-solid fa-plus"></i> Add Note';
        }
    });

    // Toggle Pin/Unpin note
    async function togglePinNote(id, isPinned) {
        try {
            const response = await fetch(`/api/notes/${id}`, {
                method: 'PATCH',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ is_pinned: isPinned })
            });

            if (!response.ok) throw new Error('Failed to update note pin');
            const updated = await response.json();

            // Update local state list
            notesData = notesData.map(n => n.id === id ? updated : n);
            applyFilterAndSearch();
        } catch (error) {
            console.error('Error toggling pin:', error);
            alert('Failed to pin/unpin note.');
        }
    }

    // Delete note
    async function deleteNote(id, cardElement) {
        try {
            const response = await fetch(`/api/notes/${id}`, {
                method: 'DELETE'
            });

            if (!response.ok) throw new Error('Failed to delete note');

            cardElement.classList.remove('animate-entrance');
            cardElement.classList.add('fade-out');
            
            cardElement.addEventListener('animationend', () => {
                cardElement.remove();
                notesData = notesData.filter(n => n.id !== id);
                applyFilterAndSearch();
            });
        } catch (error) {
            console.error('Error deleting note:', error);
            alert('Failed to delete note.');
        }
    }

    // Convert SQL timestamp string to local formatted date/time
    function formatDate(dateStr) {
        try {
            const date = new Date(dateStr.replace(' ', 'T') + 'Z');
            if (isNaN(date.getTime())) return dateStr;
            return date.toLocaleDateString(undefined, { 
                month: 'short', 
                day: 'numeric', 
                hour: '2-digit', 
                minute: '2-digit'
            });
        } catch (e) {
            return dateStr;
        }
    }

    // Helper to escape HTML characters
    function escapeHTML(str) {
        return str
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;')
            .replace(/'/g, '&#039;');
    }

    // Initial load
    fetchNotes();
});
