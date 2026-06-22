import os
import sqlite3
from flask import Flask, request, jsonify, render_template

app = Flask(__name__, template_folder='templates', static_folder='static')

DB_PATH = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'notes.db')

def get_db_connection():
    conn = sqlite3.connect(DB_PATH)
    conn.row_factory = sqlite3.Row
    return conn

def init_db():
    conn = get_db_connection()
    cursor = conn.cursor()
    # For remodeling, drop table to ensure clean schema upgrade
    cursor.execute('DROP TABLE IF EXISTS notes')
    cursor.execute('''
        CREATE TABLE notes (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            content TEXT NOT NULL,
            color TEXT NOT NULL,
            tag TEXT DEFAULT 'General',
            is_pinned INTEGER DEFAULT 0,
            created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
        )
    ''')
    conn.commit()
    conn.close()

@app.route('/')
def index():
    return render_template('index.html')

@app.route('/api/notes', methods=['GET'])
def get_notes():
    try:
        conn = get_db_connection()
        # Sort by pinned status first, then newest first
        notes = conn.execute('SELECT * FROM notes ORDER BY is_pinned DESC, id DESC').fetchall()
        conn.close()
        
        notes_list = []
        for note in notes:
            notes_list.append({
                'id': note['id'],
                'content': note['content'],
                'color': note['color'],
                'tag': note['tag'],
                'is_pinned': bool(note['is_pinned']),
                'created_at': note['created_at']
            })
        return jsonify(notes_list)
    except Exception as e:
        return jsonify({'error': str(e)}), 500

@app.route('/api/notes', methods=['POST'])
def create_note():
    try:
        data = request.get_json() or {}
        content = data.get('content', '').strip()
        color = data.get('color', '#ffffff').strip()
        tag = data.get('tag', 'General').strip()
        
        if not content:
            return jsonify({'error': 'Note content cannot be empty'}), 400
            
        conn = get_db_connection()
        cursor = conn.cursor()
        cursor.execute(
            'INSERT INTO notes (content, color, tag, is_pinned) VALUES (?, ?, ?, 0)',
            (content, color, tag)
        )
        note_id = cursor.lastrowid
        conn.commit()
        
        note = conn.execute('SELECT * FROM notes WHERE id = ?', (note_id,)).fetchone()
        conn.close()
        
        return jsonify({
            'id': note['id'],
            'content': note['content'],
            'color': note['color'],
            'tag': note['tag'],
            'is_pinned': bool(note['is_pinned']),
            'created_at': note['created_at']
        }), 201
    except Exception as e:
        return jsonify({'error': str(e)}), 500

@app.route('/api/notes/<int:note_id>', methods=['PATCH'])
def update_note(note_id):
    try:
        data = request.get_json() or {}
        
        conn = get_db_connection()
        cursor = conn.cursor()
        
        # Check if note exists
        note = conn.execute('SELECT * FROM notes WHERE id = ?', (note_id,)).fetchone()
        if not note:
            conn.close()
            return jsonify({'error': 'Note not found'}), 404
            
        is_pinned = data.get('is_pinned')
        tag = data.get('tag')
        
        update_fields = []
        params = []
        
        if is_pinned is not None:
            update_fields.append("is_pinned = ?")
            params.append(1 if is_pinned else 0)
            
        if tag is not None:
            update_fields.append("tag = ?")
            params.append(tag.strip())
            
        if not update_fields:
            conn.close()
            return jsonify({'error': 'No fields provided to update'}), 400
            
        params.append(note_id)
        query = f"UPDATE notes SET {', '.join(update_fields)} WHERE id = ?"
        cursor.execute(query, params)
        conn.commit()
        
        updated_note = conn.execute('SELECT * FROM notes WHERE id = ?', (note_id,)).fetchone()
        conn.close()
        
        return jsonify({
            'id': updated_note['id'],
            'content': updated_note['content'],
            'color': updated_note['color'],
            'tag': updated_note['tag'],
            'is_pinned': bool(updated_note['is_pinned']),
            'created_at': updated_note['created_at']
        })
    except Exception as e:
        return jsonify({'error': str(e)}), 500

@app.route('/api/notes/<int:note_id>', methods=['DELETE'])
def delete_note(note_id):
    try:
        conn = get_db_connection()
        cursor = conn.cursor()
        
        note = conn.execute('SELECT * FROM notes WHERE id = ?', (note_id,)).fetchone()
        if not note:
            conn.close()
            return jsonify({'error': 'Note not found'}), 404
            
        cursor.execute('DELETE FROM notes WHERE id = ?', (note_id,))
        conn.commit()
        conn.close()
        return jsonify({'message': 'Note deleted successfully'})
    except Exception as e:
        return jsonify({'error': str(e)}), 500

if __name__ == '__main__':
    init_db()
    app.run(host='127.0.0.1', port=5001, debug=True)
